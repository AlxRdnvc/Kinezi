import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import serve from "@fastify/static";
import {
  directoryMembers,
  familyChange,
  login,
  member,
  normalizeName,
  PHOTO_SIZE,
  shortcuts,
} from "@kinezi/protocol/identity";
import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import { z } from "zod";
import { type Database, transaction } from "./db.ts";
import { makePhoto } from "./photo.ts";
import { attachRooms } from "./rooms.ts";
import { clubStandings } from "./standings.ts";
import { historyFor } from "./store.ts";

// The name is a browser preference, not proof of identity.
const cookieName = "kinezi_name";
const fail = (reply: FastifyReply, status: number, code: string) =>
  reply.code(status).send({ ok: false, error: { code, retryable: status >= 500 } });
const ok = <T>(data: T) => ({ ok: true, data });
export async function clubApp(db: Database, origin: string) {
  const url = new URL(origin);
  const secure = url.protocol === "https:";
  if (
    url.origin !== origin ||
    (!secure && (url.hostname !== "127.0.0.1" || process.env.NODE_ENV === "production"))
  )
    throw Error("Invalid club origin");
  const options = {
    path: secure ? "/" : "/api/v1",
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
  };
  const persistent = { ...options, maxAge: 365 * 24 * 60 * 60 };
  const app = Fastify({ logger: false, bodyLimit: 2048 });
  await app.register(cookie);
  await app.register(rateLimit, { global: false });
  const limited = { config: { rateLimit: { max: 40, timeWindow: 60000 } } };
  app.setErrorHandler((err, _, res) => {
    const code = err instanceof Error && "code" in err ? err.code : null;

    if (code === "23505") return fail(res, 409, "CONFLICT");
    const status = err instanceof Error && "statusCode" in err ? err.statusCode : null;
    if (status === 429) return fail(res, 429, "LIMIT");
    if (typeof status === "number" && status < 500) return fail(res, status, "INVALID");
    return fail(res, 503, "UNAVAILABLE");
  });
  app.addHook("onRequest", async (req, res) => {
    res
      .header("Cache-Control", "no-store")
      .header("Referrer-Policy", "no-referrer")
      .header("X-Content-Type-Options", "nosniff")
      .header(
        "Content-Security-Policy",
        "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      );
    if (
      req.headers.host !== url.host ||
      (!["GET", "HEAD"].includes(req.method) && req.headers.origin !== origin)
    )
      return fail(res, 403, "DENIED");
  });
  await app.register(serve, {
    root: fileURLToPath(new URL("../../web/dist/club/", import.meta.url)),
    cacheControl: false,
  });
  const disconnect = attachRooms(app, db, url, cookieName);
  async function current(sql: Database, req: FastifyRequest) {
    const key = req.cookies[cookieName];
    if (!key) return null;
    const [row] =
      await sql`select id,name,photo_id as photo from players where normalized=${key} and disabled_at is null`;
    return row ? member.parse(row) : null;
  }
  const photoBytes = PHOTO_SIZE * PHOTO_SIZE * 4;
  app.addContentTypeParser(
    "application/octet-stream",
    { parseAs: "buffer", bodyLimit: photoBytes },
    (_, body, done) => done(null, body),
  );
  app.put("/api/v1/photo", { ...limited, bodyLimit: photoBytes }, async (req, res) => {
    const player = await current(db, req);
    if (!player) return fail(res, 401, "UNAUTHORIZED");
    if (!Buffer.isBuffer(req.body) || req.body.length !== photoBytes)
      return fail(res, 400, "INVALID");
    const photo = randomUUID();
    await db`update players set photo_id=${photo},photo_png=${makePhoto(req.body)} where id=${player.id}`;
    return ok({ ...player, photo });
  });
  app.delete("/api/v1/photo", limited, async (req, res) => {
    const player = await current(db, req);
    if (!player) return fail(res, 401, "UNAUTHORIZED");
    await db`update players set photo_id=null,photo_png=null where id=${player.id}`;
    return ok({ ...player, photo: null });
  });
  app.get<{ Params: { id: string } }>("/api/v1/photo/:id", async (req, res) => {
    if (!(await current(db, req))) return fail(res, 401, "UNAUTHORIZED");
    if (!/^[a-f0-9-]{36}$/.test(req.params.id)) return fail(res, 404, "MISSING");
    const [row] =
      await db`select photo_png from players where photo_id::text=${req.params.id} and disabled_at is null`;
    if (!row?.photo_png) return fail(res, 404, "MISSING");
    return res.type("image/png").send(row.photo_png);
  });
  app.post("/api/v1/login", limited, async (req, res) => {
    const input = login.safeParse(req.body);
    if (!input.success) return fail(res, 400, "INVALID");
    const name = input.data.name;
    const key = normalizeName(name);
    const [player] =
      await db`insert into players(name,normalized,family) values(${name},${key},${key === "cole"})
      on conflict(normalized) do update set normalized=excluded.normalized
      where players.disabled_at is null returning id,name,photo_id as photo`;
    if (!player) return fail(res, 403, "DENIED");
    res.setCookie(cookieName, key, persistent);
    return ok(member.parse(player));
  });
  app.delete("/api/v1/sessions/current", async (_, res) => {
    res.clearCookie(cookieName, options);
    return ok({ revoked: true });
  });
  app.get("/api/v1/players", async (req, res) => {
    const player = await current(db, req);
    if (!player) return fail(res, 401, "UNAUTHORIZED");
    const extra = normalizeName(player.name) === "cole" ? db`, family` : db``;
    return ok(
      directoryMembers.parse(
        await db`select id,name,photo_id as photo ${extra} from players where disabled_at is null order by normalized`,
      ),
    );
  });
  app.delete<{ Params: { id: string } }>("/api/v1/players/:id", limited, async (req, res) => {
    const actor = await current(db, req);
    if (!actor || normalizeName(actor.name) !== "cole") return fail(res, 403, "FORBIDDEN");
    const id = req.params.id;
    if (!z.uuid().safeParse(id).success || actor.id === id) return fail(res, 400, "INVALID");
    const removed = await transaction(db, async (sql) => {
      const [target] =
        await sql`select id from players where id=${id} and disabled_at is null for update`;
      if (!target) return false;
      const active =
        await sql`select 1 from table_seats s join game_tables t on t.id=s.table_id where s.player_id=${id} and (t.status in ('waiting','playing') or exists(select 1 from matches where table_id=t.id and status='finished' and closed_at>now()-interval '60 seconds'))`;
      if (active.length) return false;
      await sql`update players set normalized='deleted:'||id::text,name='— —',photo_id=null,photo_png=null,shortcuts=null,disabled_at=now() where id=${id}`;
      return true;
    });
    if (!removed) return fail(res, 409, "SEATED");
    disconnect(id);
    return ok({ removed });
  });
  app.put("/api/v1/family", limited, async (req, res) => {
    const player = await current(db, req);
    if (!player) return fail(res, 401, "UNAUTHORIZED");
    if (normalizeName(player.name) !== "cole") return fail(res, 403, "FORBIDDEN");
    const input = familyChange.safeParse(req.body);
    if (!input.success || input.data.id === player.id) return fail(res, 400, "INVALID");
    const changed =
      await db`update players set family=${input.data.family} where id=${input.data.id} and disabled_at is null returning id`;
    if (!changed.length) return fail(res, 404, "MISSING");
    return ok(input.data);
  });
  app.get("/api/v1/standings", async (req, res) => {
    const player = await current(db, req);
    if (!player) return fail(res, 401, "UNAUTHORIZED");
    const allowed =
      (await db`select family from players where id=${player.id}`)[0]?.family === true;
    const family = (req.query as { group?: unknown }).group === "radanovici";
    if (family && !allowed) return fail(res, 403, "FORBIDDEN");
    return { ...ok(await clubStandings(db, player.id, family)), familyAccess: allowed };
  });
  app.get("/api/v1/shortcuts", async (req, res) => {
    const player = await current(db, req);
    if (!player) return fail(res, 401, "UNAUTHORIZED");
    const [row] = await db`select shortcuts from players where id=${player.id}`;
    return ok(shortcuts.nullable().parse(row?.shortcuts));
  });
  app.put("/api/v1/shortcuts", limited, async (req, res) => {
    const player = await current(db, req);
    if (!player) return fail(res, 401, "UNAUTHORIZED");
    const input = shortcuts.nullable().safeParse(req.body);
    if (!input.success) return fail(res, 400, "INVALID");
    await db`update players set shortcuts=${input.data === null ? null : JSON.stringify(input.data)}::text::jsonb where id=${player.id} and disabled_at is null`;
    return ok(input.data);
  });
  app.get("/api/v1/history", async (req, res) => {
    const player = await current(db, req);
    if (!player) return fail(res, 401, "UNAUTHORIZED");
    const cursor = z.strictObject({ before: z.uuid().optional() }).safeParse(req.query);
    if (!cursor.success) return fail(res, 400, "INVALID");
    return ok(await historyFor(db, cursor.data.before));
  });
  app.get("/api/v1/me", async (req, res) => {
    const player = await current(db, req);
    if (!player) return fail(res, 401, "UNAUTHORIZED");
    res.setCookie(cookieName, normalizeName(player.name), persistent);
    return ok(player);
  });
  return app;
}
