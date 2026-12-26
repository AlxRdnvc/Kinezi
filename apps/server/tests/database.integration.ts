import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import test from "node:test";
import { migrateDatabase, openDatabase } from "../src/db.ts";
import {
  historyFor,
  createTable,
  reserveSeat,
  ready,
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
    assert.equal(await reserveSeat(db, table, b), 1);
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
            ? { type: "play", cardIds: [hand[0]] }
            : { type: "pass" };
      const intent = {
        ...action,
        actionId: randomUUID(),
        dealId: deal,
        matchId,
        tableId: table,
        expectedVersion: version,
      };
      if (version === 100) assert.deepEqual(await historyFor(db, host), []);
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
    assert.equal((await db`select count(*)::int n from match_actions`)[0]?.n, 422);
  } finally {
    // Only this test's random, isolated schema is disposable.
    try {
      await db`drop schema if exists ${db(schema)} cascade`;
    } finally {
      await db.end();
    }
  }
});
