import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import test from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { io, type Socket } from "socket.io-client";
import { state, ack, type State } from "@kinezi/protocol";
import { directory, lobby } from "@kinezi/protocol/lobby";
import { openDatabase, migrateDatabase } from "../../server/src/db.ts";
import { clubApp, secret } from "../../server/src/identity.ts";
import { createTable, reserveSeat, ready, start } from "../../server/src/store.ts";

const origin = "http://127.0.0.1:5196";
type Player = {
  id: string;
  token: string;
  seat: number;
  socket?: Socket;
  state?: State;
  received: number;
};
type Table = {
  id: string;
  matchId: string;
  players: Player[];
  times: number[];
  rtt: number;
  leader: number;
  retries: number;
};
async function waitFor(check: () => boolean) {
  const deadline = Date.now() + 15000;
  while (!check()) {
    if (Date.now() > deadline) throw Error("Client state did not converge");
    await sleep(10);
  }
}
test("six independent club tables, retry and restart", { timeout: 240000 }, async () => {
  const schema = `test_${randomUUID().replaceAll("-", "")}`;
  const db = openDatabase(process.env, schema);
  const sockets: Socket[] = [];
  const tables: Table[] = [];
  let app = await clubApp(db, origin);
  let violations = 0,
    bytes = 0;
  const base = process.memoryUsage().rss;
  let peak = base;
  const memory = setInterval(() => {
    peak = Math.max(peak, process.memoryUsage().rss);
  }, 250);
  const connect = async (table: Table, player: Player) => {
    const socket = (game: boolean) => {
      const client = io(origin, {
        path: "/api/v1/socket.io",
        forceNew: true,
        autoConnect: false,
        reconnection: false,
        transports: ["websocket"],
        extraHeaders: { Origin: origin, Cookie: `kinezi_club=${player.token}` },
        auth: game ? { protocol: 1, tableId: table.id } : { protocol: 1 },
      });
      client.onAny((event, ...args) => {
        bytes += Buffer.byteLength(JSON.stringify([event, ...args]));
      });
      sockets.push(client);
      return client;
    };
    const home = socket(false);
    let listed = false;
    home.on("club:tables", (raw) => {
      const result = directory.safeParse(raw);
      if (!result.success) {
        violations++;
        return;
      }
      if (result.data.length === 6)
        listed = tables.every((t, i) =>
          result.data.some(
            (row) =>
              row.id === t.id &&
              row.status === "playing" &&
              row.names.length === 3 &&
              row.names.every((name, j) => name === `Member-${i}-${j}`),
          ),
        );
    });
    let online = false;
    home.on("club:lobby", (raw) => {
      const data = lobby.safeParse(raw);
      if (!data.success || data.data.tables.some((t) => t.id !== table.id)) violations++;
      else online = data.data.online.length === 18;
    });
    const prior = player.state;
    let loaded = false;
    const game = socket(true);
    player.socket = game;
    game.on("table:state", (raw) => {
      const data = state.safeParse(raw);
      if (data.success && !data.data.control) throw Error("Missing seat control");
      if (
        !data.success ||
        data.data.tableId !== table.id ||
        data.data.matchId !== table.matchId ||
        data.data.view.self !== player.seat
      ) {
        violations++;
        return;
      }
      if (
        !loaded &&
        prior &&
        (prior.version !== data.data.version ||
          JSON.stringify(prior.view) !== JSON.stringify(data.data.view))
      )
        violations++;
      player.state = data.data;
      loaded = true;
    });
    game.on("chat:message", (raw) => {
      if (raw.text !== table.id) violations++;
      player.received++;
    });
    home.connect();
    game.connect();
    await waitFor(() => online && loaded && listed);
  };
  async function play(table: Table, end: number) {
    const players = table.players;
    const leader = players[table.leader];
    assert(leader?.state);
    const from = leader.state.version;
    for (let version = from; version < end; version++) {
      await waitFor(() => players.every((p) => p.state?.version === version));
      const { turn, deal, hand } = leader.state.view;
      const actor = players[turn ?? table.leader];
      assert(actor?.socket);
      const move =
        turn === null
          ? { type: "next" }
          : turn === table.leader
            ? { type: "play", cardIds: [version === 0 ? 0 : hand[0]] }
            : { type: "pass" };
      const input = {
        ...move,
        actionId: randomUUID(),
        tableId: table.id,
        matchId: table.matchId,
        dealId: deal,
        expectedVersion: version,
      };
      const startTime = performance.now();
      await sleep(table.rtt / 2);
      const submit = async () => {
        const receipt = ack.parse(await actor.socket?.timeout(8000).emitWithAck("game:act", input));
        assert(
          receipt.ok &&
            receipt.data.acceptedVersion === version + 1 &&
            receipt.data.actionId === input.actionId,
        );
      };
      await submit();
      if (version % 37 === 0) {
        // Treat a delivered acknowledgement as lost and resend the same envelope.
        table.retries++;
        await submit();
      }
      await sleep(table.rtt / 2);
      table.times.push(performance.now() - startTime);
    }
    await waitFor(() => players.every((p) => p.state?.version === end));
  }
  try {
    await migrateDatabase(db, schema);
    for (let index = 0; index < 6; index++) {
      const players: Player[] = [];
      for (let seat = 0; seat < 3; seat++) {
        const id = randomUUID(),
          token = secret(),
          name = `Member-${index}-${seat}`;
        await db`insert into players(id,name,normalized) values(${id},${name},${name.toLowerCase()})`;
        await db`insert into sessions(digest,player_id,expires_at) values(${createHash("sha256").update(token).digest("hex")},${id},now()+interval '1 hour')`;
        players.push({ id, seat, token, received: 0 });
      }
      const owner = players[0];
      assert(owner);
      const id = await createTable(db, owner.id, randomUUID());
      for (const p of players) {
        await reserveSeat(db, id, p.id);
        await ready(db, id, p.id, true);
      }
      const matchId = await start(db, id, owner.id, randomUUID());
      tables.push({
        id,
        matchId,
        players,
        times: [],
        leader: 0,
        retries: 0,
        rtt: index < 3 ? 30 : 150,
      });
    }
    for (const end of [187, 422]) {
      await app.listen({ port: 5196, host: "127.0.0.1" });
      await Promise.all(tables.flatMap((t) => t.players.map((p) => connect(t, p))));
      for (const t of tables) {
        if (end === 187) {
          assert.equal(new Set(t.players.flatMap((p) => p.state?.view.hand ?? [])).size, 48);
          t.leader = t.players.findIndex((p) => p.state?.view.hand.includes(0));
          assert(t.leader >= 0);
          assert(
            await t.players[0]?.socket
              ?.timeout(5000)
              .emitWithAck("chat:send", { clientId: randomUUID(), text: t.id }),
          );
        }
      }
      await waitFor(() => tables.every((t) => t.players.every((p) => p.received === 1)));
      await Promise.all(tables.map((t) => play(t, end)));
      assert.equal(violations, 0);
      if (end === 187) {
        await app.close();
        for (const s of sockets.splice(0)) s.disconnect();
        app = await clubApp(db, origin);
      }
    }
    for (const t of tables) {
      const totals = t.players[0]?.state?.view.totals;
      for (const p of t.players) {
        assert.equal(p.state?.view.phase, "finished");
        assert.deepEqual(p.state.view.totals, totals);
        assert.equal(p.state.view.scores.length, 9);
      }
    }
    assert.equal((await db`select count(*)::int as n from match_actions`)[0]?.n, 2532);
    assert.equal((await db`select count(*)::int as n from deal_results`)[0]?.n, 162);
    const latency = [30, 150].map((rtt) => {
      const values = tables
        .filter((t) => t.rtt === rtt)
        .flatMap((t) => t.times)
        .sort((a, b) => a - b);
      return { rtt, p95: Math.round(values[Math.floor(values.length * 0.95)] ?? 0) };
    });
    console.log({
      latency,
      bytes,
      peakMiB: Math.round(peak / 1048576),
      baselineMiB: Math.round(base / 1048576),
      retries: tables.reduce((n, t) => n + t.retries, 0),
      violations,
    });
  } finally {
    clearInterval(memory);
    for (const s of sockets) s.disconnect();
    await app.close();
    try {
      await db`drop schema if exists ${db(schema)} cascade`;
    } finally {
      await db.end();
    }
  }
});
