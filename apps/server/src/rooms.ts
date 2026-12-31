import { randomUUID } from "node:crypto";
import { abandon, restore, type Seat, serialize } from "@kinezi/engine";
import { control, intent, observation, state, sync } from "@kinezi/protocol";
import { type Command, clubAuth, command, directory, lobby } from "@kinezi/protocol/lobby";
import type { FastifyInstance } from "fastify";
import { Server, type Socket } from "socket.io";
import { Chat } from "./chat.ts";
import { Connections } from "./connections.ts";
import { type Database, transaction } from "./db.ts";
import {
  commitMove,
  createTable,
  observe,
  ready,
  rematch,
  reserveSeat,
  resume,
  start,
} from "./store.ts";
import { Calls } from "./voice.ts";

type Client = {
  observer: boolean;
  socket: Socket;
  player: string;
  name: string;
  username: string;
  table?: string | undefined;
};
type Ballot = { members: string[]; absent: string; version: number; voters: Set<string> };
type Member = { id: string; name: string; ready: boolean; seat: Seat };
type Row = {
  id: string;
  host: string;
  revision: number;
  status: string;
  match_id: string | null;
  version: number;
  seats: Member[];
};
async function rooms(db: Database, player: string) {
  return db<
    Row[]
  >`select t.id,t.host,t.revision,case when t.status='closed' then 'finished' else t.status end as status,m.id as match_id,coalesce(m.version,0) as version,
 case when t.status='closed' then greatest(0,ceil(extract(epoch from (m.closed_at+interval '60 seconds'-clock_timestamp()))*1000)::int) else 0 end as remaining,
 json_agg(json_build_object('photo',p.photo_id,'id',p.id,'name',p.name,'ready',s.ready,'seat',s.seat) order by s.seat) as seats
 from game_tables t join table_seats s on t.id=s.table_id join players p on s.player_id=p.id
 left join matches m on m.id=(select id from matches where table_id=t.id order by created_at desc,id desc limit 1)
 where (t.status in ('waiting','playing') or (t.status='closed' and m.status='finished'
 and m.closed_at>clock_timestamp()-interval '60 seconds' and exists(select 1 from table_seats where table_id=t.id and not ready))) and exists(select 1 from table_seats where table_id=t.id and player_id=${player})
 group by t.id,m.id order by t.created_at desc`;
}

async function endMatch(
  db: Database,
  cmd: Extract<Command, { type: "vote" }>,
  votes: Ballot,
  isValid: () => boolean,
) {
  await transaction(db, async (sql) => {
    const [row] =
      await sql`select snapshot from matches where id=${cmd.matchId} and table_id=${cmd.tableId} and version=${cmd.version} and status='playing' for update`;
    const game = row && restore(JSON.stringify(row.snapshot));
    if (
      !game ||
      !isValid() ||
      votes.voters.size !== 2 ||
      !game.players.includes(cmd.absent) ||
      !game.players.every((p) => p === cmd.absent || votes.voters.has(p))
    )
      throw Error("STALE");
    await sql`update matches set status='abandoned',closed_at=now(),version=version+1,snapshot=${serialize(abandon(game))}::text::jsonb where id=${cmd.matchId}`;
    await sql`update game_tables set status='closed',revision=revision+1 where id=${cmd.tableId}`;
  });
}

export function attachRooms(app: FastifyInstance, db: Database, origin: URL, cookieName: string) {
  const io = new Server(app.server, {
    path: "/api/v1/socket.io",
    transports: ["websocket"],
    serveClient: false,
    pingInterval: 5000,
    pingTimeout: 7000,
    maxHttpBufferSize: 4096,
    allowRequest: (req, done) =>
      done(null, req.headers.host === origin.host && req.headers.origin === origin.origin),
  });
  // Waiting seats belong to the live process. Never restore stale reservations.
  app.addHook("onReady", async () => {
    await db`update game_tables set status='closed',revision=revision+1 where status='waiting'`;
  });
  const calls = new Calls(db);
  const chat = new Chat();
  const clients = new Map<string, Client>();
  const tables = new Map<string, Connections>();
  const votes = new Map<string, Ballot>();
  const queues = new Map<string, Promise<void>>();
  const online = () =>
    new Map([...clients.values()].map((c) => [c.player, { id: c.player, name: c.name }]));
  async function refresh(tableId?: string) {
    const members = tableId
      ? new Set(
          (
            await db<
              { player_id: string }[]
            >`select player_id from table_seats where table_id=${tableId}`
          ).map((row) => row.player_id),
        )
      : undefined;
    // Keep discovery separate from membership checks and private lobby projections.
    const friends = online();
    const listings =
      tableId || !friends.size
        ? undefined
        : directory.parse(
            await db`
      select t.id,t.status,jsonb_array_length(m.snapshot->'previous')+1 as deal,
      json_agg(coalesce((select sum(points)::int from deal_results where match_id=m.id and player_id=p.id),0) order by s.seat) as totals,json_agg(p.photo_id order by s.seat) as photos,json_agg(p.name order by s.seat) as names
      from game_tables t join table_seats s on t.id=s.table_id join players p on p.id=s.player_id
      left join matches m on m.table_id=t.id and m.status='playing' where t.status in ('waiting','playing') and p.id in ${db([...friends.keys()])} group by t.id,m.id order by t.created_at desc,t.id`,
          );
    const pictures = friends.size
      ? await db`select id,photo_id from players where id in ${db([...friends.keys()])}`
      : [];
    await Promise.all(
      [...clients.values()]
        .filter((c) => !c.table && (!members || members.has(c.player)))
        .map(async (c) => {
          const list = await rooms(db, c.player);
          const data = lobby.parse({
            online: [...friends.values()].map((p) => ({
              ...p,
              photo: pictures.find((row) => row.id === p.id)?.photo_id ?? null,
            })),
            tables: list.map(({ match_id, ...row }) => ({
              ...row,
              matchId: match_id,
              countdown:
                starts.get(row.id)?.revision === row.revision
                  ? Math.max(0, (starts.get(row.id)?.deadline ?? 0) - Date.now())
                  : undefined,
              votes: [...(votes.get(row.id)?.voters ?? [])],
            })),
          });
          if (c.socket.connected) {
            c.socket.emit("club:lobby", data);
            if (listings) c.socket.emit("club:tables", listings);
          }
        }),
    );
  }
  let refreshQueue = Promise.resolve();
  function notify(tableId?: string) {
    refreshQueue = refreshQueue
      .then(() => refresh(tableId))
      .catch(() => {
        for (const c of clients.values()) c.socket.conn.close();
      });
  }
  function queue(id: string, work: () => Promise<void>) {
    const tail = (queues.get(id) ?? Promise.resolve()).then(work).catch(() => {
      for (const c of clients.values()) if (c.table === id) c.socket.conn.close();
    });
    queues.set(id, tail);
    void tail.then(() => {
      if (queues.get(id) === tail) queues.delete(id);
    });
  }
  async function publish(table: string) {
    // Concurrent joins enter the global registry before their seat is bound in this queue.
    const connections = tables.get(table);
    const watchers = [...clients.values()].filter((c) => c.observer && c.table === table);
    if (watchers.length) {
      const data = await observe(db, table);
      const onlineSeats = data?.view.players.map((name) =>
        [...clients.values()].some((c) => !c.observer && c.table === table && c.name === name),
      );
      for (const watcher of watchers) {
        if (data)
          watcher.socket.emit("table:observe", observation.parse({ ...data, online: onlineSeats }));
        else {
          watcher.socket.emit("club:closed");
          watcher.socket.disconnect(true);
        }
      }
    }
    if (!connections) return;
    const group = [...clients.values()].filter(
      (c) => !c.observer && c.table === table && connections.has(c.socket.id),
    );
    const present = new Set<number>();
    const views = await Promise.all(
      group.map(async (c) => {
        const data = await resume(db, table, c.player);
        if (data) present.add(data.view.self);
        return { c, data };
      }),
    );
    for (const { c, data } of views) {
      if (!data || data.view.phase === "abandoned") {
        c.socket.emit("club:closed");
        c.socket.disconnect(true);
        continue;
      }
      if (c.socket.connected)
        c.socket.emit(
          "table:state",
          state.parse({
            ...data,
            control: connections.controls(c.socket.id),
            online: [0, 1, 2].map((i) => present.has(i)),
          }),
        );
    }
    return views.some(({ data }) => data?.view.turn === null);
  }
  async function authorize(username: string) {
    const [user] = await db<
      { id: string; name: string }[]
    >`select id,name from players where normalized=${username} and disabled_at is null`;
    return user;
  }
  const starts = new Map<string, { timer: NodeJS.Timeout; revision: number; deadline: number }>();
  function cancelStart(id: string) {
    clearTimeout(starts.get(id)?.timer);
    starts.delete(id);
  }
  async function schedule(table: string, player: string) {
    const row = (await rooms(db, player)).find((r) => r.id === table);
    if (row && starts.get(table)?.revision === row.revision) return;
    cancelStart(table);
    if (
      row?.status !== "waiting" ||
      row.seats.length !== 3 ||
      !row.seats.every((s) => s.ready && online().has(s.id))
    )
      return;
    const timer = setTimeout(
      () =>
        queue(table, async () => {
          if (starts.get(table)?.timer !== timer) return;
          starts.delete(table);
          try {
            if (row.seats.every((s) => online().has(s.id)))
              await start(db, table, row.host, randomUUID(), row.revision);
          } catch {
            // A concurrent departure invalidates the locked revision.
            await db`update table_seats set ready=false where table_id=${table} and exists(select 1 from game_tables where id=${table} and status='waiting' and revision=${row.revision})`;
          } finally {
            notify();
          }
        }),
      5000,
    );
    starts.set(table, { timer, revision: row.revision, deadline: Date.now() + 5000 });
  }
  async function manage(player: string, cmd: Command) {
    if (cmd.type === "create") return { tableId: await createTable(db, player, cmd.requestId) };
    const table = cmd.tableId;
    if (cmd.type === "sit") {
      await reserveSeat(db, table, player);
      return { tableId: table };
    }
    const row = (await rooms(db, player)).find((r) => r.id === table);
    if (!row) throw Error("DENIED");
    if (cmd.type === "rematch") {
      if (
        cmd.ready &&
        row.seats.every((s) => s.ready || s.id === player) &&
        !row.seats.every((s) => online().has(s.id))
      )
        throw Error("OFFLINE");
      const started = await rematch(db, table, player, cmd.matchId, cmd.revision, cmd.ready);
      if (started) {
        for (const c of clients.values())
          if (c.table === table) {
            c.socket.emit("club:closed");
            c.socket.disconnect(true);
          }
        tables.delete(table);
      }
      return {};
    }
    if (cmd.type === "depart") {
      if (row.match_id !== cmd.matchId || row.status === "waiting") throw Error("STALE");
      await transaction(db, async (sql) => {
        const [match] =
          await sql`select status,snapshot from matches where id=${cmd.matchId} and table_id=${table} for update`;
        const [parent] =
          await sql`select status,revision from game_tables where id=${table} for update`;
        if (!match || match.status !== row.status || parent?.revision !== row.revision)
          throw Error("STALE");
        if (match.status === "playing") {
          const game = restore(JSON.stringify(match.snapshot));
          if (!game?.players.includes(player)) throw Error("DENIED");
          await sql`update matches set status='abandoned',closed_at=now(),version=version+1,snapshot=${serialize(abandon(game))}::text::jsonb where id=${cmd.matchId}`;
        } else {
          await sql`delete from table_seats where table_id=${table}`;
        }
        await sql`update game_tables set status='closed',revision=revision+1 where id=${table}`;
      });
      votes.delete(table);
      calls.close(table);
      await publish(table);
      return {};
    }
    if (cmd.type === "vote") {
      const members = row.seats.map((p) => p.id);
      const valid = () =>
        members.length === 3 &&
        members.includes(cmd.absent) &&
        members.every((p) => online().has(p) === (p !== cmd.absent));
      if (
        !valid() ||
        cmd.absent === player ||
        row.match_id !== cmd.matchId ||
        row.version !== cmd.version
      )
        throw Error("STALE");
      const ballot = votes.get(table) ?? {
        members,
        absent: cmd.absent,
        version: cmd.version,
        voters: new Set<string>(),
      };
      if (ballot.absent !== cmd.absent || ballot.version !== cmd.version) throw Error("STALE");
      if (cmd.confirm) ballot.voters.add(player);
      else ballot.voters.delete(player);
      votes.set(table, ballot);
      if (ballot.voters.size === 2) {
        try {
          await endMatch(db, cmd, ballot, () => votes.get(table) === ballot && valid());
        } finally {
          votes.delete(table);
        }
        calls.close(table);
        for (const c of clients.values())
          if (members.includes(c.player) && !c.table) c.socket.emit("club:abandoned", table);
        await publish(table);
      }
      return {};
    }
    if (row.status !== "waiting") throw Error("FROZEN");
    if (cmd.type === "remove") {
      if (row.host !== player || cmd.target === player) throw Error("DENIED");
      await transaction(db, async (sql) => {
        const changed = await sql`update game_tables set revision=revision+1
          where id=${table} and status='waiting' and host=${player} and revision=${cmd.revision}`;
        if (!changed.count) throw Error("STALE");
        const removed =
          await sql`delete from table_seats where table_id=${table} and player_id=${cmd.target} and seat<>0`;
        if (!removed.count) throw Error("STALE");
      });
      for (const c of clients.values())
        if (!c.table && c.player === cmd.target) c.socket.emit("club:removed", table);
    }
    if (cmd.type === "ready") {
      await ready(db, table, player, cmd.ready);
      await schedule(table, player);
    }
    if (cmd.type === "start") throw Error("FROZEN");
    if (cmd.type === "leave")
      await transaction(db, async (sql) => {
        const [parent] =
          await sql`select host from game_tables where id=${table} and status='waiting' for update`;
        if (!parent) throw Error("FROZEN");
        if (parent.host === player)
          await sql`update game_tables set status='closed',revision=revision+1 where id=${table}`;
        else {
          await sql`delete from table_seats where table_id=${table} and player_id=${player}`;
          await sql`update game_tables set revision=revision+1 where id=${table}`;
        }
      });
    return {};
  }
  // Hide an empty game immediately, but allow a brief whole-table network outage.
  const emptyTimers = new Map<string, { timer: NodeJS.Timeout; players: string[] }>();
  let closing = false;
  async function checkEmptyGames(player: string) {
    if (closing) return;
    const games = await db<
      { id: string; players: string[] }[]
    >`select t.id,array_agg(s.player_id) players from game_tables t join table_seats s on t.id=s.table_id where t.status='playing' and exists(select 1 from table_seats where table_id=t.id and player_id=${player}) group by t.id`;
    for (const { id, players } of games) {
      if (players.some((p) => online().has(p)) || closing || emptyTimers.has(id)) continue;
      const timer = setTimeout(() => {
        emptyTimers.delete(id);
        queue(id, async () => {
          await transaction(db, async (sql) => {
            const [match] =
              await sql`select id,snapshot from matches where table_id=${id} and status='playing' for update`;
            if (!match || closing) return;
            const game = restore(JSON.stringify(match.snapshot));
            if (!game || game.players.some((p) => online().has(p))) return;
            await sql`update matches set status='abandoned',closed_at=now(),version=version+1,snapshot=${serialize(abandon(game))}::text::jsonb where id=${match.id}`;
            await sql`update game_tables set status='closed',revision=revision+1 where id=${id}`;
          });
          notify();
        });
      }, 30000);
      emptyTimers.set(id, { timer, players });
    }
  }
  async function vacate(player: string) {
    await transaction(db, async (sql) => {
      await sql`select id from players where id=${player} for update`;
      const rows = await sql<
        { id: string; host: string }[]
      >`select t.id,t.host from game_tables t join table_seats s on s.table_id=t.id where s.player_id=${player} and t.status='waiting' for update of t`;
      for (const row of rows) {
        await sql`delete from table_seats where table_id=${row.id} and player_id=${player}`;
        const [next] =
          await sql`select player_id from table_seats where table_id=${row.id} order by seat limit 1`;
        if (!next)
          await sql`update game_tables set status='closed',revision=revision+1 where id=${row.id}`;
        else {
          if (row.host === player)
            await sql`update table_seats set seat=0 where table_id=${row.id} and player_id=${next.player_id}`;
          await sql`update game_tables set host=${row.host === player ? next.player_id : row.host},revision=revision+1 where id=${row.id}`;
        }
      }
    });
  }
  io.use(async (socket, next) => {
    const input = clubAuth.safeParse(socket.handshake.auth);
    const key = app.parseCookie(socket.handshake.headers.cookie ?? "")[cookieName];
    if (!input.success || !key) return next(Error("DENIED"));
    try {
      const user = await authorize(key);
      if (!user) return next(Error("DENIED"));
      const table = input.data.tableId;
      const observer = !!input.data.observe;
      if (observer) {
        if (
          !table ||
          !(await db`select 1 from game_tables where id=${table} and status='playing'`).length ||
          (await rooms(db, user.id)).some((r) => r.id === table)
        )
          return next(Error("DENIED"));
      } else if (
        table &&
        !(await rooms(db, user.id)).some((r) => r.id === table && r.status === "playing")
      )
        return next(Error("DENIED"));

      socket.data.client = {
        player: user.id,
        name: user.name,
        username: key,
        table,
        socket,
        observer,
      };
    } catch {
      return next(Error("DENIED"));
    }
    next();
  });
  io.on("connection", (socket) => {
    const c: Client = socket.data.client;
    const { table, player } = c;
    const wasOnline = online().has(player);
    clients.set(socket.id, c);
    for (const [id, entry] of emptyTimers)
      if (entry.players.includes(player)) {
        clearTimeout(entry.timer);
        emptyTimers.delete(id);
      }
    if (!wasOnline) for (const [id, v] of votes) if (v.absent === player) votes.delete(id);
    if (!table || !wasOnline) notify();
    socket.on("disconnect", () => {
      clients.delete(socket.id);
      if (!online().has(player))
        for (const [id, v] of votes) if (v.members.includes(player)) votes.delete(id);
      if (!online().has(player)) {
        refreshQueue = refreshQueue.then(() => vacate(player)).then(() => checkEmptyGames(player));
        notify();
      } else if (!table) notify();
      if (table)
        queue(table, async () => {
          if (c.observer) return;
          tables.get(table)?.disconnect(socket.id);
          if (![...clients.values()].some((x) => !x.observer && x.table === table))
            tables.delete(table);
          await publish(table);
        });
    });
    let count = 0,
      signals = 0,
      windowStart = Date.now();
    socket.use(([event], next) => {
      if (Date.now() - windowStart > 60000) {
        count = 0;
        signals = 0;
        windowStart = Date.now();
      }
      if (event === "voice:audio") {
        if (!table) next();
        return;
      }
      if (event === "voice:signal") {
        if (++signals <= 120) next();
        return;
      }
      if (++count > 100) {
        socket.disconnect(true);
        return;
      }
      next();
    });
    // The authenticated socket fixes the channel. No client-supplied destination.
    const channel = table ?? "lobby";
    socket.on("chat:sync", (reply: unknown) => {
      if (typeof reply === "function") reply(chat.history(channel));
    });
    socket.on("chat:send", (input: unknown, reply: unknown) => {
      if (typeof reply !== "function" || !socket.connected) return;
      const result = chat.send(channel, { id: player, name: c.name }, input);
      reply(result.ok);
      if (result.ok && !result.duplicate) {
        for (const recipient of clients.values()) {
          if (recipient.table === table && recipient.socket.connected)
            recipient.socket.emit("chat:message", result.message);
        }
      }
    });
    if (!table) {
      calls.attach(socket, player, c.name, async (id) => {
        if ((await authorize(c.username))?.id !== c.player) return false;
        return (await rooms(db, player)).some((r) => r.id === id && r.status === "playing");
      });
      socket.on("club:command", (input: unknown, reply: unknown) => {
        if (typeof reply !== "function") return;
        const parsed = command.safeParse(input);
        if (!parsed.success) return reply({ ok: false });
        const cmd = parsed.data;
        queue(cmd.type === "create" ? player : cmd.tableId, async () => {
          try {
            if (!socket.connected || (await authorize(c.username))?.id !== c.player)
              throw Error("DENIED");
            const data = await manage(player, cmd);
            reply({ ok: true, data });
          } catch {
            reply({ ok: false });
          }
          notify();
        });
      });
      return;
    }
    if (c.observer) {
      queue(table, async () => {
        if (!socket.connected) return;
        await publish(table);
        if (socket.connected)
          for (const peer of clients.values())
            if (peer.table === table && !peer.observer) peer.socket.emit("table:watching", c.name);
      });
      return;
    }
    queue(table, async () => {
      const data = await resume(db, table, player);
      if (!data || !socket.connected) return;
      const group = tables.get(table) ?? new Connections();
      group.connect(socket.id, data.view.self);
      tables.set(table, group);
      await publish(table);
    });
    socket.on("table:sync", (input: unknown) => {
      if (sync.safeParse(input).data?.tableId === table)
        queue(table, async () => {
          await publish(table);
        });
    });
    socket.on("table:control", (input: unknown) => {
      if (control.safeParse(input).data?.tableId === table)
        queue(table, async () => {
          tables.get(table)?.take(socket.id);
          await publish(table);
        });
    });
    socket.on("game:act", (input: unknown, reply: unknown) => {
      if (typeof reply !== "function") return;
      queue(table, async () => {
        const move = intent.safeParse(input);
        if (
          !socket.connected ||
          !tables.get(table)?.controls(socket.id) ||
          move.data?.tableId !== table ||
          (await authorize(c.username))?.id !== c.player
        )
          return reply({ ok: false, error: "FORBIDDEN" });
        const result = await commitMove(db, player, input);
        if (result.ok) votes.delete(table);
        const endedDeal = await publish(table);
        reply(result);
        if (result.ok) notify(endedDeal || move.data.type === "next" ? undefined : table);
      });
    });
  });
  app.addHook("preClose", async () => {
    closing = true;
    for (const id of starts.keys()) cancelStart(id);
    for (const { timer } of emptyTimers.values()) clearTimeout(timer);
    io.disconnectSockets(true);
    await refreshQueue;
    io.engine.close();
  });
  return (id: string) => {
    for (const c of clients.values()) if (c.player === id) c.socket.disconnect(true);
    notify();
  };
}
