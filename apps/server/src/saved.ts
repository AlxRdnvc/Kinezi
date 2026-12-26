import { createHash, randomUUID } from "node:crypto";
import { SEATS, type Seat } from "@kinezi/engine";
import { state, type Ack } from "@kinezi/protocol";
import { Connections } from "./connections.ts";
import { type Database, migrateDatabase, openDatabase, transaction } from "./db.ts";
import { commitMove, createTable, ready, reserveSeat, resume, start } from "./store.ts";

const digest = (value: string) => createHash("sha256").update(value).digest("hex");

// Isolated development fixture. Never seed the club schema with trial identities.
export async function savedTrial() {
  if (process.env.NODE_ENV === "production" || process.env.KINEZI_LOCAL_DB !== "1")
    throw Error("Local trial only");
  const schema = process.env.KINEZI_TRIAL_SCHEMA ?? "trial";
  if (schema === "public") throw Error("Reserved schema");
  const db = openDatabase(process.env, schema);
  await migrateDatabase(db, schema);
  const players: string[] = [];
  for (const name of ["Cole", "Nikola", "Ana"]) {
    const [row] = await db<
      { id: string }[]
    >`insert into players(name,normalized) values(${name},${name.toLowerCase()})
 on conflict(normalized) do update set name=excluded.name returning id`;
    if (!row) throw Error("Missing trial player");
    players.push(row.id);
  }
  const host = players[0];
  if (!host) throw Error("Missing host");
  const [prior] = await db<
    { id: string; status: string }[]
  >`select id,status from game_tables where host=${host} and status<>'closed' order by created_at desc limit 1`;
  const table = prior?.id ?? (await createTable(db, host, randomUUID()));
  if (prior?.status !== "playing") {
    for (const player of players) {
      await reserveSeat(db, table, player);
      await ready(db, table, player, true);
    }
    await start(db, table, host, randomUUID());
  }
  return new SavedTable(db, table, players);
}

class SavedTable extends Connections {
  private db: Database;
  readonly tableId: string;
  private players: string[];
  constructor(db: Database, tableId: string, players: string[]) {
    super();
    this.db = db;
    this.tableId = tableId;
    this.players = players;
  }
  async join() {
    return transaction(this.db, async (sql) => {
      await sql`select id from game_tables where id=${this.tableId} for update`;
      const [free] = await sql<
        { player_id: string }[]
      >`select player_id from table_seats s where table_id=${this.tableId} and not exists
 (select 1 from sessions where player_id=s.player_id and revoked_at is null and expires_at>now()) order by seat limit 1`;
      if (!free) return null;
      const token = randomUUID();
      await sql`insert into sessions(digest,player_id,expires_at) values(${digest(token)},${free.player_id},now()+interval '7 days')`;
      return token;
    });
  }
  async authenticate(token: string) {
    const [row] = await this.db<
      { player_id: string }[]
    >`select player_id from sessions where digest=${digest(token)} and revoked_at is null and expires_at>now()`;
    return SEATS.find((i) => this.players[i] === row?.player_id);
  }
  private player(seat: Seat | undefined) {
    return seat === undefined ? undefined : this.players[seat];
  }
  async project(client: string) {
    const seat = this.clients.get(client);
    const player = this.player(seat);
    if (!player || seat === undefined) throw Error("Unknown connection");
    const snapshot = await resume(this.db, this.tableId, player);
    if (!snapshot || snapshot.view.self !== seat) throw Error("Invalid trial seat");
    const online = new Set(this.clients.values());
    return state.parse({
      ...snapshot,
      control: this.controllers.get(seat) === client,
      online: SEATS.map((i) => online.has(i)),
    });
  }
  async act(client: string, input: unknown): Promise<Ack> {
    const seat = this.clients.get(client);
    const player = this.player(seat);
    if (!player || seat === undefined || this.controllers.get(seat) !== client)
      return { ok: false, error: "FORBIDDEN" };
    return commitMove(this.db, player, input);
  }
}
