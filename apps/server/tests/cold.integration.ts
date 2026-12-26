import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { resolve } from "node:path";
import test from "node:test";
import postgres from "postgres";
import { migrateDatabase } from "../src/db.ts";
import { backup, restoreBackup } from "../src/backup.ts";
import { commitMove, createTable, ready, reserveSeat, resume, start } from "../src/store.ts";

test("recover an encrypted archive after a private PostgreSQL stop and cold start", async () => {
  const bin = resolve(".tools/pg/node_modules/@embedded-postgres/darwin-x64/native/bin");
  const dir = await mkdtemp(resolve(".tools/cold-"));
  const data = resolve(dir, "data");
  const archive = resolve(dir, "test.kzb");
  const ctl = (...args: string[]) =>
    execFileSync(resolve(bin, "pg_ctl"), ["-D", data, "-w", "-t", "20", ...args], {
      stdio: "pipe",
    });
  let up = false;
  function boot() {
    ctl(
      "start",
      "-l",
      resolve(dir, "postgres.log"),
      "-o",
      "-c listen_addresses='' -c unix_socket_directories=.. -c log_min_error_statement=panic",
    );
    up = true;
  }
  function stop() {
    ctl("stop", "-m", "fast");
    up = false;
  }
  const connect = (schema: string) =>
    postgres({
      host: dir,
      port: 5432,
      username: "fixture",
      database: "postgres",
      connection: { search_path: schema },
      onnotice: () => {},
      connect_timeout: 4,
    });
  const key = randomBytes(32).toString("base64url");
  const players = [randomUUID(), randomUUID(), randomUUID()] as const;
  const host = players[0];
  let db: ReturnType<typeof connect> | undefined;
  try {
    execFileSync(
      resolve(bin, "initdb"),
      [
        "-D",
        data,
        "-U",
        "fixture",
        "--auth-local=trust",
        "--auth-host=reject",
        "--encoding=UTF8",
        "--locale=C",
      ],
      { stdio: "pipe" },
    );
    boot();
    db = connect("public");
    await migrateDatabase(db);
    for (const id of players)
      await db`insert into players(id,name,normalized) values(${id},${id.slice(0, 12)},${id})`;
    const tableId = await createTable(db, host, randomUUID());
    for (const player of players) {
      await reserveSeat(db, tableId, player);
      await ready(db, tableId, player, true);
    }
    const matchId = await start(db, tableId, host, randomUUID());
    const initial = await resume(db, tableId, host);
    assert(initial && initial.view.turn !== null);
    const actor = players[initial.view.turn];
    const move = {
      tableId,
      matchId,
      actionId: randomUUID(),
      type: "play",
      cardIds: [0],
      dealId: 1,
      expectedVersion: 0,
    };
    const receipt = await commitMove(db, actor, move);
    assert(receipt.ok);
    const before = await resume(db, tableId, actor);
    await backup(db, archive, key);
    await db.end();
    db = undefined;
    stop();
    boot();
    db = connect("public");
    assert.deepEqual(await resume(db, tableId, actor), before);
    await db.end();
    const schema = `test_${randomBytes(16).toString("hex")}`;
    db = connect(schema);
    await migrateDatabase(db, schema);
    await restoreBackup(db, archive, key);
    assert.deepEqual(await commitMove(db, actor, move), receipt);
    assert.deepEqual(await resume(db, tableId, actor), before);
  } finally {
    await db?.end();
    if (up) stop();
    await rm(dir, { recursive: true, force: true });
  }
});
