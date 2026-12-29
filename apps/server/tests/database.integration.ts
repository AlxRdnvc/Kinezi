import { randomBytes } from "node:crypto";
import { stat, unlink } from "node:fs/promises";
import { backup, restoreBackup } from "../src/backup.ts";
import { clubStandings } from "../src/standings.ts";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import test from "node:test";
import { migrateDatabase, openDatabase } from "../src/db.ts";
import {
  historyFor,
  createTable,
  reserveSeat,
  ready,
  rematch,
  start,
  resume,
  commitMove,
} from "../src/store.ts";

test("empty schema, competing seats, durable moves, rollback and restart", async () => {
  const schema = `test_${randomUUID().replaceAll("-", "")}`;
  let db = openDatabase(process.env, schema);
  try {
    await migrateDatabase(db, schema);
    await migrateDatabase(db, schema);
    const ids = Array.from({ length: 4 }, () => randomUUID());
    const [host, b, c, d] = ids;
    if (!host || !b || !c || !d) throw Error("fixture");
    for (const id of ids)
      await db`insert into players(id,name,normalized) values(${id},${id.slice(0, 16)},${id})`;
    const request = randomUUID();
    const table = await createTable(db, host, request);
    assert.equal(await createTable(db, host, request), table);
    const competing = await Promise.allSettled([
      reserveSeat(db, table, b),
      createTable(db, b, randomUUID()),
    ]);
    assert.equal(competing.filter((result) => result.status === "fulfilled").length, 1);
    if (competing[1]?.status === "fulfilled") {
      await db`update game_tables set status='closed' where id=${competing[1].value}`;
    }
    assert.equal(await reserveSeat(db, table, b), 1);
    await assert.rejects(createTable(db, b, randomUUID()), /SEATED/);
    const seats = await Promise.allSettled([c, d].map((id) => reserveSeat(db, table, id)));
    assert.equal(seats.filter((s) => s.status === "fulfilled").length, 1);
    const members = [host, b, seats[0]?.status === "fulfilled" ? c : d];
    const outsider = members[2] === c ? d : c;
    await assert.rejects(start(db, table, host, randomUUID()), /NOT_READY/);
    await Promise.all(members.map((id) => ready(db, table, id, true)));
    const started = await Promise.allSettled(
      [randomUUID(), randomUUID()].map((key) => start(db, table, host, key)),
    );
    assert.equal(started.filter((s) => s.status === "fulfilled").length, 1);
    await assert.rejects(reserveSeat(db, table, outsider), /FROZEN/);
    assert.equal(await resume(db, table, outsider), null);
    const initial = await resume(db, table, host);
    assert(initial);
    const leader = initial.view.turn;
    assert(leader !== null);
    const { matchId } = initial;
    const move = {
      type: "play",
      cardIds: [0],
      tableId: table,
      matchId,
      dealId: 1,
      expectedVersion: 0,
      actionId: randomUUID(),
    };
    const actor = members[leader];
    assert(actor);
    assert.equal((await commitMove(db, outsider, move)).ok, false);
    // A failing receipt insert must also undo the earlier snapshot update.
    await db`alter table match_actions add constraint injected_failure check(version<>1)`;
    await assert.rejects(commitMove(db, actor, move), { code: "23514" });
    assert.equal((await resume(db, table, host))?.version, 0);
    await db`alter table match_actions drop constraint injected_failure`;
    const receipts = await Promise.all([commitMove(db, actor, move), commitMove(db, actor, move)]);
    assert(receipts[0]?.ok);
    assert.deepEqual(receipts[0], receipts[1]);
    await db.end();
    db = openDatabase(process.env, schema);
    assert.deepEqual(await commitMove(db, actor, move), receipts[0]);
    assert.equal((await resume(db, table, actor))?.view.hand.length, 15);
    for (let version = 1; version < 422; version++) {
      const snapshot = await resume(db, table, actor);
      assert(snapshot);
      assert.equal(snapshot.version, version);
      const { turn, deal, hand } = snapshot.view;
      const player = members[turn ?? leader];
      assert(player);
      const action =
        turn === null
          ? { type: "next" }
          : turn === leader
            ? { type: "play", cardIds: [Math.min(...hand)] }
            : { type: "pass" };
      const intent = {
        ...action,
        actionId: randomUUID(),
        dealId: deal,
        matchId,
        tableId: table,
        expectedVersion: version,
      };
      if (version === 100) {
        assert.deepEqual(await historyFor(db, host), []);
        assert.deepEqual(await clubStandings(db, host), []);
      }
      if (version === 45) {
        await db`alter table deal_results add constraint injected_failure check (deal<>1)`;
        await assert.rejects(commitMove(db, player, intent), { code: "23514" });
        assert.equal((await resume(db, table, actor))?.version, 45);
        await db`alter table deal_results drop constraint injected_failure`;
      }
      assert((await commitMove(db, player, intent)).ok);
    }
    assert.deepEqual(await historyFor(db, outsider), []);
    const final = await resume(db, table, host);
    assert.equal(final?.view.phase, "finished");
    assert.equal(final?.view.scores.length, 9);
    for (const id of members) {
      const [report] = await historyFor(db, id);
      assert.equal(report?.id, matchId);
      assert.deepEqual(report?.players, final?.view.players);
      assert.deepEqual(report?.scores, final?.view.scores);
      assert.deepEqual(report?.totals, final?.view.totals);
      assert.deepEqual(report?.lowest, final?.view.lowest);
    }
    assert.equal((await db`select count(*)::int n from deal_results`)[0]?.n, 27);
    const board = await clubStandings(db, host);
    assert.equal(board.length, 3);
    assert(board.every((r) => r.wins + r.draws + r.seconds + r.thirds === r.matches));
    for (const [i, id] of members.entries()) {
      await db`update players set family=true where id=${id}`;
      if (i === 1) assert.equal((await clubStandings(db, host)).length, 3);
    }
    assert.deepEqual(await clubStandings(db, host), []);
    assert.equal((await clubStandings(db, host, true)).length, 3);
    for (const id of members) await db`update players set family=false where id=${id}`;
    assert.equal(board.find((r) => r.self)?.name, host.slice(0, 16));
    for (const [i, name] of final.view.players.entries()) {
      const row = board.find((r) => r.name === name);
      assert.equal(row?.penalties, final.view.totals[i]);
      assert.equal(
        row?.wins,
        Number(final.view.lowest?.length === 1 && final.view.lowest[0] === i),
      );
    }
    assert.equal(
      board.reduce((n, r) => n + r.deals, 0),
      9,
    );
    const revision = async () =>
      Number((await db`select revision from game_tables where id=${table}`)[0]?.revision);
    const rev = await revision();
    const consent = (id: string, v: number, accept = true) =>
      rematch(db, table, id, matchId, v, accept);
    await assert.rejects(consent(outsider, rev), /DENIED/);
    await db`update matches set closed_at=now()-interval '61 seconds' where id=${matchId}`;
    await assert.rejects(consent(host, rev), /STALE/);
    await db`update matches set closed_at=now() where id=${matchId}`;
    await consent(host, rev);
    await assert.rejects(consent(host, rev, false), /STALE/);
    await consent(host, rev + 1, false);
    await consent(b, rev + 2);
    const third = members[2];
    assert(third);
    await consent(third, rev + 3);
    assert.equal((await resume(db, table, host))?.matchId, matchId);
    const agreed = await Promise.allSettled([consent(host, rev + 4), consent(host, rev + 4)]);
    assert.equal(agreed.filter((r) => r.status === "fulfilled").length, 1);
    const fresh = await resume(db, table, host);
    assert(fresh);
    assert.notEqual(fresh.matchId, matchId);
    assert.deepEqual(fresh.view.players, final.view.players);
    assert.equal(fresh.version, 0);
    assert.equal(fresh.view.hand.length, 16);
    assert.deepEqual(fresh.view.totals, [0, 0, 0]);
    assert.equal((await commitMove(db, actor, { ...move, actionId: randomUUID() })).ok, false);
    assert.equal((await resume(db, table, host))?.version, 0);
    assert.deepEqual((await historyFor(db, host))[0]?.scores, final.view.scores);
    // Play the public maximum in the new match, whoever was dealt it.
    const maximum = async () => {
      for (let v = 0; v < 4; v++) {
        const current = await resume(db, table, host);
        assert(current && current.view.turn !== null);
        const who = members[current.view.turn];
        assert(who);
        const own = await resume(db, table, who);
        assert(own);
        const high = v > 0 && own.view.hand.includes(47);
        const input = {
          tableId: table,
          matchId: fresh.matchId,
          actionId: randomUUID(),
          expectedVersion: v,
          dealId: 1,
          ...(v === 0 || high ? { type: "play", cardIds: [high ? 47 : 0] } : { type: "pass" }),
        };
        const ack = await commitMove(db, who, input);
        assert(ack.ok);
        if (!high) continue;
        const next = await resume(db, table, who);
        assert(next && next.view.turn === own.view.self);
        assert.deepEqual(next.view.strongest, [47]);
        const early = {
          ...input,
          actionId: randomUUID(),
          expectedVersion: v + 1,
          cardIds: [next.view.hand[0]],
        };
        assert.deepEqual(await commitMove(db, who, input), ack);
        assert.deepEqual(await commitMove(db, who, early), { ok: false, error: "ILLEGAL" });
        await new Promise((resolve) => setTimeout(resolve, 3050));
        assert((await commitMove(db, who, early)).ok);
        return;
      }
      assert.fail("Maximum was never played");
    };
    const target = `test_${randomUUID().replaceAll("-", "")}`;
    const copy = `.tools/${target}.kzb`;
    const key = randomBytes(32).toString("base64url");
    let destination = openDatabase(process.env, target);
    try {
      await migrateDatabase(destination, target);
      await db`insert into sessions(digest,player_id,expires_at) values('fixture',${host},now()+interval '1 day')`;
      await db`insert into invitations(digest,issuer,kind,expires_at,remaining) values('fixture',${host},'club',now()+interval '1 day',1)`;
      await backup(db, copy, key);
      assert.equal((await stat(copy)).mode & 0o777, 0o600);
      await assert.rejects(backup(db, copy, key), { code: "EEXIST" });
      await assert.rejects(restoreBackup(destination, copy, randomBytes(32).toString("base64url")));
      await destination`alter table deal_results add constraint simulated_failure check (deal<>9)`;
      await assert.rejects(restoreBackup(destination, copy, key), { code: "23514" });
      assert.equal((await destination`select id from players`).length, 0);
      await destination`alter table deal_results drop constraint simulated_failure`;
      await restoreBackup(destination, copy, key);
      await assert.rejects(restoreBackup(destination, copy, key), /not empty/);
      await destination.end();
      destination = openDatabase(process.env, target);
      await migrateDatabase(destination, target);
      assert.deepEqual(await historyFor(destination, host), await historyFor(db, host));
      assert.deepEqual(await clubStandings(destination, host), board);
      assert.deepEqual(await resume(destination, table, host), fresh);
      assert.equal((await destination`select 1 from sessions`).length, 0);
      assert.equal((await destination`select 1 from invitations`).length, 0);
      assert.deepEqual(await commitMove(destination, actor, move), receipts[0]);
      const nextActor = members[fresh.view.turn ?? -1];
      assert(nextActor);
      assert(
        (
          await commitMove(destination, nextActor, {
            ...move,
            matchId: fresh.matchId,
            actionId: randomUUID(),
          })
        ).ok,
      );
      assert.equal((await resume(destination, table, host))?.version, 1);
      assert.equal((await resume(db, table, host))?.version, 0);
    } finally {
      await destination.end();
      await db`drop schema if exists ${db(target)} cascade`;
      await unlink(copy).catch(() => {});
    }
    // Synthetic score ledger in this disposable schema for deterministic tie cases.
    await db`update deal_results set points=1`;
    await db`update deal_results set points=0 where seat=(deal-1)%3`;
    const tied = await clubStandings(db, host);
    assert(tied.every((r) => r.rank === 1 && r.draws === 1 && r.wins === 0 && r.penalties === 6));
    await db`update deal_results set points=2 where seat=2 and points=1`;
    const pair = await clubStandings(db, host);
    assert.deepEqual(
      pair.map((r) => [r.rank, r.draws]),
      [
        [1, 1],
        [1, 1],
        [3, 0],
      ],
    );
    await db`update deal_results set points=2 where seat=1 and points=1`;
    assert.deepEqual(
      (await clubStandings(db, host)).map((r) => [r.rank, r.wins, r.draws]),
      [
        [1, 1, 0],
        [2, 0, 0],
        [2, 0, 0],
      ],
    );
    await maximum();
    const second = randomUUID();
    await db`insert into matches(id,table_id,request_id,status,snapshot,closed_at)
      select ${second},table_id,${randomUUID()},status,snapshot,now() from matches where id=${matchId}`;
    await db`insert into deal_results(match_id,deal,player_id,seat,points)
      select ${second},deal,case when seat=2 then ${outsider}::uuid else player_id end,seat,
      case when points=0 then 0 when seat=0 then 2 when seat=2 then 3 else 1 end
      from deal_results where match_id=${matchId}`;
    const mixed = await clubStandings(db, host);
    assert.deepEqual(
      mixed.map((r) => [r.rank, r.matches, r.penalties]),
      [
        [1, 2, 18],
        [1, 2, 18],
        [3, 1, 12],
        [4, 1, 18],
      ],
    );
    await db`update matches set status='abandoned' where id=${second}`;
    await db`update matches set status='abandoned' where id=${matchId}`;
    assert.deepEqual(await clubStandings(db, host), []);
    assert.equal(
      (await db`select count(*)::int n from match_actions where match_id=${matchId}`)[0]?.n,
      422,
    );
  } finally {
    // Only this test's random, isolated schema is disposable.
    try {
      await db`drop schema if exists ${db(schema)} cascade`;
    } finally {
      await db.end();
    }
  }
});
