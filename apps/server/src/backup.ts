import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { z } from "zod";
import { transaction, type Database } from "./db.ts";

// Logical format for the small club. Sessions and invitation links never travel.
const tables = [
  "players",
  "game_tables",
  "table_seats",
  "matches",
  "match_actions",
  "deal_results",
] as const;
const format = Buffer.from("KINEZI-01");
const entry = z.strictObject({
  table: z.enum(tables),
  columns: z.array(z.string()),
  rows: z.array(z.record(z.string(), z.unknown())),
});
const archive = z.strictObject({
  createdAt: z.iso.datetime(),
  entries: z.array(entry).length(tables.length),
});
const maxSize = 64 * 1024 * 1024;

function readKey(value: string) {
  const key = Buffer.from(value, "base64url");
  if (key.length !== 32 || key.toString("base64url") !== value) throw Error("Invalid backup key");
  return key;
}
async function columns(sql: Database, table: string) {
  const result = await sql<
    { name: string }[]
  >`select attname || ':' || format_type(atttypid,atttypmod) as name from pg_attribute where attrelid=${table}::regclass and attnum>0 and not attisdropped order by attnum`;
  return result.map((r) => r.name);
}
export async function backup(db: Database, path: string, secret: string) {
  const key = readKey(secret);
  const data = await transaction(db, async (sql) => {
    await sql`set transaction isolation level repeatable read, read only`;
    const entries = [];
    for (const table of tables) {
      const rows = await sql<
        { data: Record<string, unknown> }[]
      >`select to_jsonb(t) as data from ${sql(table)} t`;
      entries.push({
        table,
        columns: await columns(sql, table),
        rows: rows.map((row) => row.data),
      });
    }
    return { entries, createdAt: new Date().toISOString() };
  });
  const plain = Buffer.from(JSON.stringify(data));
  if (plain.length > maxSize) throw Error("Archive too large");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(format);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  await writeFile(path, Buffer.concat([format, iv, cipher.getAuthTag(), body]), {
    flag: "wx",
    mode: 0o600,
    flush: true,
  });
}

export async function restoreBackup(db: Database, path: string, secret: string) {
  const key = readKey(secret);
  const data = await readFile(path);
  const n = format.length;
  if (
    !data.subarray(0, n).equals(format) ||
    data.length <= n + 28 ||
    data.length > maxSize + n + 28
  )
    throw Error("Invalid archive");
  const cipher = createDecipheriv("aes-256-gcm", key, data.subarray(n, n + 12));
  cipher.setAAD(format);
  cipher.setAuthTag(data.subarray(n + 12, n + 28));
  const plain = Buffer.concat([cipher.update(data.subarray(n + 28)), cipher.final()]);
  const parsed = archive.parse(JSON.parse(plain.toString("utf8")));
  await transaction(db, async (sql) => {
    await sql`lock table players,game_tables,table_seats,matches,match_actions,deal_results,sessions,invitations in access exclusive mode nowait`;
    for (const table of [...tables, "sessions", "invitations"]) {
      if ((await sql`select 1 from ${sql(table)} limit 1`).length)
        throw Error("Destination is not empty");
    }
    for (const [i, item] of parsed.entries.entries()) {
      if (
        item.table !== tables[i] ||
        JSON.stringify(item.columns) !== JSON.stringify(await columns(sql, item.table))
      )
        throw Error("Incompatible database");
      await sql`insert into ${sql(item.table)} select * from jsonb_populate_recordset(null::${sql(item.table)},${JSON.stringify(item.rows)}::text::jsonb)`;
    }
  });
}
