import { randomInt, randomUUID } from "node:crypto";
import {
  type Match,
  type Points,
  totals,
  lowestSeats,
  type Seat,
  SEATS,
  restore,
  serialize,
  strongestCards,
  startMatch,
  viewFor,
  publicView,
} from "@kinezi/engine";
import { STRONGEST_MS, type Ack, intent, matchHistory } from "@kinezi/protocol";
import { transaction, type Database } from "./db.ts";
import { secureDeal } from "./deal.ts";
import { fingerprintOf, transition } from "./transition.ts";

type Row = { id: string; version: number; status: string; snapshot: unknown };
function decode(row: Row) {
  const game = restore(JSON.stringify(row.snapshot));
  if (
    !game ||
    row.status !==
      (game.phase === "finished" || game.phase === "abandoned" ? game.phase : "playing")
  )
    throw Error("INVALID_SNAPSHOT");
  return game;
}

// Serialize competing joins from different devices even across different tables.
async function available(sql: Database, player: string, except?: string) {
  await sql`select id from players where id=${player} for update`;
  const [busy] = await sql`select 1 from table_seats s join game_tables t on t.id=s.table_id
    where s.player_id=${player} and t.id is distinct from ${except ?? null}::uuid
    and (t.status in ('waiting','playing') or exists (
      select 1 from matches where table_id=t.id and status='finished'
      and closed_at>clock_timestamp()-interval '60 seconds'
      and id=(select id from matches where table_id=t.id order by created_at desc,id desc limit 1)
    )) limit 1`;
  if (busy) throw Error("SEATED");
}

export async function createTable(db: Database, host: string, request: string) {
  return transaction(db, async (sql) => {
    await sql`select id from players where id=${host} for update`;
    const [prior] = await sql<
      { id: string }[]
    >`select id from game_tables where host=${host} and request_id=${request}`;
    if (prior) return prior.id;
    await available(sql, host);
    const [table] = await sql<
      { id: string }[]
    >`insert into game_tables(host,request_id) values(${host},${request})
 returning id`;
    if (!table) throw Error("CREATE_FAILED");
    await sql`insert into table_seats(table_id,seat,player_id) values(${table.id},0,${host}) on conflict do nothing`;
    return table.id;
  });
}

// Lock the same parent row as start.
export async function reserveSeat(db: Database, table: string, player: string) {
  return transaction(db, async (sql) => {
    await available(sql, player, table);
    const [parent] = await sql`select status from game_tables where id=${table} for update`;
    const seats = await sql<
      { seat: Seat; player_id: string }[]
    >`select seat,player_id from table_seats where table_id=${table}`;
    const existing = seats.find((s) => s.player_id === player);
    if (existing) return existing.seat;
    if (parent?.status !== "waiting") throw Error("FROZEN");
    const seat = SEATS.find((i) => !seats.some((s) => s.seat === i));
    if (seat === undefined) throw Error("FULL");
    await sql`insert into table_seats(table_id,seat,player_id) values(${table},${seat},${player})`;
    await sql`update game_tables set revision=revision+1 where id=${table}`;
    return seat;
  });
}
export async function ready(
  db: Database,
  table: string,
  player: string,
  value: boolean,
  present?: (id: string) => boolean,
) {
  await transaction(db, async (sql) => {
    const [parent] = await sql`select status from game_tables where id=${table} for update`;
    if (parent?.status !== "waiting") throw Error("FROZEN");
    const changed =
      await sql`update table_seats set ready=${value} where table_id=${table} and player_id=${player} and ready<>${value}`;
    if (value && present) {
      const seats = await sql<
        { player_id: string }[]
      >`select player_id from table_seats where table_id=${table} and ready`;
      if (!seats.some((s) => s.player_id === player)) throw Error("DENIED");
      if (seats.length === 3) {
        if (!seats.every((s) => present(s.player_id))) throw Error("OFFLINE");
        await beginGame(sql, table, randomUUID());
        return;
      }
    }
    if (changed.count) await sql`update game_tables set revision=revision+1 where id=${table}`;
  });
}
export async function start(
  db: Database,
  table: string,
  host: string,
  request: string,
  revision?: number,
) {
  return transaction(db, async (sql) => {
    const [parent] =
      await sql`select status,revision from game_tables where id=${table} and host=${host} for update`;
    if (!parent) throw Error("FORBIDDEN");
    const [prior] = await sql<
      { id: string }[]
    >`select id from matches where table_id=${table} and request_id=${request}`;
    if (prior) return prior.id;
    if (revision !== undefined && parent.revision !== revision) throw Error("STALE");
    if (parent.status !== "waiting") throw Error("FROZEN");
    return beginGame(sql, table, request);
  });
}

export function rematch(
  db: Database,
  table: string,
  player: string,
  matchId: string,
  revision: number,
  consent: boolean,
) {
  return transaction(db, async (sql) => {
    const [parent] =
      await sql`select revision from game_tables where id=${table} and status='closed' for update`;
    if (!parent || parent.revision !== revision) throw Error("STALE");
    const [latest] =
      await sql`select id,status,closed_at>clock_timestamp()-interval '60 seconds' as recent from matches where table_id=${table} order by created_at desc,id desc limit 1`;
    if (latest?.id !== matchId || latest.status !== "finished" || !latest.recent)
      throw Error("STALE");
    const seats = await sql`select player_id,ready from table_seats where table_id=${table}`;
    const self = seats.find((s) => s.player_id === player);
    if (!self || seats.length !== 3 || seats.every((s) => s.ready)) throw Error("DENIED");
    if (self.ready === consent) return null;
    await sql`update table_seats set ready=${consent} where table_id=${table} and player_id=${player}`;
    if (consent && seats.every((s) => s.ready || s.player_id === player))
      return beginGame(sql, table, randomUUID());
    await sql`update game_tables set revision=revision+1 where id=${table}`;
    return null;
  });
}

async function beginGame(sql: Database, table: string, request: string) {
  const seats = await sql<
    { player_id: string }[]
  >`select player_id from table_seats where table_id=${table} and ready order by seat`;
  const [a, b, c] = seats;
  if (!a || !b || !c) throw Error("NOT_READY");
  const game = startMatch(
    [a.player_id, b.player_id, c.player_id],
    randomInt(3) as Seat,
    secureDeal(),
  );
  const [match] = await sql<
    { id: string }[]
  >`insert into matches(table_id,request_id,snapshot) values(${table},${request},${serialize(game)}::text::jsonb) returning id`;
  if (!match) throw Error("START_FAILED");
  await sql`update game_tables set status='playing', revision=revision+1 where id=${table}`;
  return match.id;
}

// Receipt timestamps survive reconnects and process restarts.
async function holding(db: Database, row: Row) {
  const [recent] = await db`select 1 from match_actions where match_id=${row.id}
    and version=${row.version} and created_at > clock_timestamp() - ${STRONGEST_MS}::int * interval '1 millisecond'`;
  return !!recent;
}

export async function resume(db: Database, table: string, player: string) {
  const [row] = await db<
    Row[]
  >`select m.id,m.version,m.status,m.snapshot from matches m join table_seats s on s.table_id=m.table_id where m.table_id=${table} and s.player_id=${player} order by m.created_at desc limit 1`;
  if (!row) return null;
  const game = decode(row);
  const view = viewFor(game, player);
  if (!view) return null;
  return decorate(db, row, game, table, view);
}

export async function observe(db: Database, table: string) {
  const [row] = await db<
    Row[]
  >`select id,version,status,snapshot from matches where table_id=${table} order by created_at desc,id desc limit 1`;
  if (!row || row.status === "abandoned") return null;
  const game = decode(row);
  return decorate(db, row, game, table, publicView(game));
}

async function decorate<T extends ReturnType<typeof publicView>>(
  db: Database,
  row: Row,
  game: Match,
  table: string,
  view: T,
) {
  if (view.strongest && !(await holding(db, row))) delete view.strongest;
  const names = await db<
    { id: string; name: string; photo: string | null }[]
  >`select id,name,photo_id as photo from players where id in ${db([...game.players])}`;
  view.players = game.players.map((id) => names.find((p) => p.id === id)?.name ?? "");
  const photos = game.players.map((id) => names.find((p) => p.id === id)?.photo ?? null);
  return {
    tableId: table,
    matchId: row.id,
    version: row.version,
    view: photos.some(Boolean) ? { ...view, photos } : view,
  };
}

function failure(error: Extract<Ack, { ok: false }>["error"]): Ack {
  return { ok: false, error };
}
function receipt(matchId: string, actionId: string, acceptedVersion: number): Ack {
  return { ok: true, data: { matchId, actionId, acceptedVersion } };
}

// The caller binds player to the controlling session. Publish only after this promise resolves.
export async function commitMove(db: Database, player: string, input: unknown): Promise<Ack> {
  const parsed = intent.safeParse(input);
  if (!parsed.success) return failure("INVALID");
  const move = parsed.data;
  const { matchId, actionId, tableId } = move;
  return transaction(db, async (sql) => {
    const [row] = await sql<
      (Row & { seat: Seat })[]
    >`select m.id,m.status,m.snapshot,m.version,s.seat from matches m join table_seats s on s.table_id=m.table_id
 where m.id=${matchId} and m.table_id=${tableId} and s.player_id=${player} for update of m`;
    if (!row) return failure("FORBIDDEN");
    const game = decode(row);
    if (game.players[row.seat] !== player) return failure("FORBIDDEN");
    const fingerprint = fingerprintOf(move);
    const [prior] = await sql<
      { actor: string; fingerprint: string; version: number }[]
    >`select actor,fingerprint,version from match_actions where match_id=${matchId} and action_id=${actionId}`;
    if (prior)
      return prior.actor === player && prior.fingerprint === fingerprint
        ? receipt(matchId, actionId, prior.version)
        : failure("ACTION_ID_CONFLICT");
    if (row.version !== move.expectedVersion || game.deal !== move.dealId) return failure("STALE");
    if (strongestCards(game) && (await holding(sql, row))) return failure("ILLEGAL");
    const next: Match | null = transition(game, row.seat, move);
    if (!next) return failure("ILLEGAL");
    const version = row.version + 1;
    const done = next.phase === "finished";
    await sql`update matches set version=${version},snapshot=${serialize(next)}::text::jsonb,status=${done ? "finished" : "playing"},closed_at=case when ${done} then now() end where id=${matchId}`;
    await sql`insert into match_actions(match_id,action_id,actor,version,deal,fingerprint,created_at) values(${matchId},${actionId},${player},${version},${game.deal},${fingerprint},clock_timestamp())`;
    if (next.scores.length > game.scores.length) {
      const score = next.scores.at(-1);
      if (!score) throw Error("MISSING_SCORE");
      const rows = SEATS.map((seat) => ({
        match_id: matchId,
        seat,
        player_id: game.players[seat],
        points: score.points[seat],
        deal: game.deal,
      }));
      await sql`insert into deal_results ${sql(rows)}`;
    }
    if (done) {
      const [count] =
        await sql`select count(*)::int as n from deal_results where match_id=${matchId}`;
      if (count?.n !== 27) throw Error("INCOMPLETE_MATCH");
      await sql`update table_seats set ready=false where table_id=${tableId}`;
      await sql`update game_tables set status='closed',revision=revision+1 where id=${tableId}`;
    }
    return receipt(matchId, actionId, version);
  });
}

// Read only the score ledger. Each player must occupy one seat for all nine deals.
export async function historyFor(db: Database, player: string) {
  const rows = await db<
    { id: string; closed_at: Date | string; names: string[]; deals: Points[] }[]
  >`
    with recent as (
      select m.id,m.closed_at from matches m
      where m.status='finished' and exists (
        select 1 from deal_results r where r.match_id=m.id and r.player_id=${player}
      )
      order by m.closed_at desc,m.id desc limit 20
    ), deals as (
      select m.id,m.closed_at,r.deal,
        jsonb_agg(p.name order by r.seat) as names,
        jsonb_agg(r.points order by r.seat) as points
      from recent m join deal_results r on r.match_id=m.id join players p on p.id=r.player_id
      group by m.id,m.closed_at,r.deal having count(*)=3
    )
    select id, closed_at, names, jsonb_agg(points order by deal) as deals
    from deals group by id,closed_at,names having count(*)=9
    order by closed_at desc,id desc`;
  return matchHistory.parse(
    rows.map((row) => {
      const scores = row.deals.map((points, i) => {
        const winner = SEATS.find((s) => points[s] === 0);
        if (winner === undefined) throw Error("INVALID_SCORE");
        return { deal: i + 1, points, winner };
      });
      const sums = totals(scores);
      return {
        id: row.id,
        finishedAt: new Date(row.closed_at).toISOString(),
        players: row.names,
        scores: scores.map(({ deal, points }) => ({ deal, points })),
        totals: sums,
        lowest: lowestSeats(sums),
      };
    }),
  );
}
