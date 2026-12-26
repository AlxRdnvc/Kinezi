import { clubStandings } from "./standings.ts";
import { historyFor } from "./store.ts";
import { attachRooms } from "./rooms.ts";
import { createHash, randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import serve from "@fastify/static";
import {
  account,
  identity,
  inviteId,
  issued,
  issueInput,
  member,
  profileInput,
  recoveryInput,
} from "@kinezi/protocol/identity";
import { type Database, transaction } from "./db.ts";

export const secret = () => randomBytes(32).toString("base64url");
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const cookieName = "kinezi_club";
const fail = (reply: FastifyReply, status: number, code: string) =>
  reply.code(status).send({ ok: false, error: { code, retryable: status >= 500 } });
const ok = <T>(data: T) => ({ ok: true, data });
class Denied extends Error {}

export async function clubApp(db: Database, origin: string, setup?: string) {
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
  const bootstrap = setup ? digest(setup) : null;
  const deadline = Date.now() + 3600000;
  const app = Fastify({ logger: false, bodyLimit: 2048 });
  await app.register(cookie);
  await app.register(rateLimit, { global: false });
  const limited = { config: { rateLimit: { max: 10, timeWindow: 60000 } } };
  app.setErrorHandler((err, _, res) => {
    const code = err instanceof Error && "code" in err ? err.code : null;
    if (err instanceof Denied) return fail(res, 403, "DENIED");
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
  const revoke = attachRooms(app, db, url, cookieName);
  const sessionKey = (req: FastifyRequest) => digest(req.cookies[cookieName] ?? "");
  async function current(sql: Database, req: FastifyRequest) {
    const [row] =
      await sql`select p.id,p.name,p.avatar,p.owner from players p join sessions s on p.id=s.player_id
 where s.digest=${sessionKey(req)} and s.expires_at>now() and s.revoked_at is null and p.disabled_at is null for share of p,s`;
    return row ? member.parse(row) : null;
  }
  async function establish(sql: Database, player: unknown, recoveryCode: string) {
    const data = identity.parse({ player, recoveryCode });
    const token = secret();
    await sql`insert into sessions(digest,player_id,expires_at) values(${digest(token)},${data.player.id},now()+interval '30 days')`;
    return { token, data };
  }

  app.post("/api/v1/profiles", limited, async (req, res) => {
    const input = profileInput.safeParse(req.body);
    if (!input.success) return fail(res, 400, "INVALID");
    const { name, invite, avatar } = input.data;
    const recovery = secret();
    const hash = digest(invite);
    const owner = hash === bootstrap && Date.now() < deadline;
    const result = await transaction(db, async (sql) => {
      if (owner) {
        await sql`lock table players in share row exclusive mode`;
        if ((await sql`select id from players where owner`).length) throw new Denied();
      } else {
        const taken =
          await sql`update invitations i set remaining=remaining-1 where i.digest=${hash} and kind='club' and remaining>0 and revoked_at is null and expires_at>now()
 and exists(select 1 from players where id=i.issuer and owner and disabled_at is null) returning id`;
        if (!taken.count) throw new Denied();
      }
      const [player] =
        await sql`insert into players(name,normalized,avatar,recovery_digest,owner) values
 (${name},${name.toLowerCase().normalize("NFKC")},${avatar ?? null},${digest(recovery)},${owner}) returning id,name,owner,avatar`;
      return establish(sql, player, recovery);
    });
    res.setCookie(cookieName, result.token, { ...options, maxAge: 2592000 });
    return ok(result.data);
  });

  app.post("/api/v1/sessions/recover", limited, async (req, res) => {
    const input = recoveryInput.safeParse(req.body);
    if (!input.success) return fail(res, 400, "INVALID");
    const recovery = secret();
    const result = await transaction(db, async (sql) => {
      const [player] =
        await sql`update players set recovery_digest=${digest(recovery)} where recovery_digest=${digest(input.data.recoveryCode)} and disabled_at is null returning id,name,owner,avatar`;
      if (!player) throw new Denied();
      const { id } = member.parse(player);
      await sql`update sessions set revoked_at=now() where player_id=${id} and revoked_at is null`;
      return establish(sql, player, recovery);
    });
    res.setCookie(cookieName, result.token, { ...options, maxAge: 2592000 });
    revoke(result.data.player.id, true);
    return ok(result.data);
  });

  app.delete("/api/v1/sessions/current", async (req, res) => {
    await db`update sessions set revoked_at=now() where digest=${sessionKey(req)} and revoked_at is null`;
    revoke(sessionKey(req));
    res.clearCookie(cookieName, options);
    return ok({ revoked: true });
  });
  app.get("/api/v1/standings", async (req, res) => {
    const player = await current(db, req);
    if (!player) return fail(res, 401, "UNAUTHORIZED");
    return ok(await clubStandings(db, player.id));
  });
  app.get("/api/v1/history", async (req, res) => {
    const player = await current(db, req);
    if (!player) return fail(res, 401, "UNAUTHORIZED");
    return ok(await historyFor(db, player.id));
  });
  app.get("/api/v1/me", async (req, res) => {
    const player = await current(db, req);
    if (!player) return fail(res, 401, "UNAUTHORIZED");
    const rows = player.owner
      ? await db<
          { id: string; expires_at: string | Date }[]
        >`select id,expires_at from invitations where kind='club' and issuer=${player.id} and remaining>0 and revoked_at is null and expires_at>now() order by expires_at desc`
      : [];
    return ok(
      account.parse({
        player,
        invitations: rows.map((r) => ({
          id: r.id,
          expiresAt: new Date(r.expires_at).toISOString(),
        })),
      }),
    );
  });
  app.post("/api/v1/invitations", limited, async (req, res) => {
    if (!issueInput.safeParse(req.body).success) return fail(res, 400, "INVALID");
    const token = secret();
    return transaction(db, async (sql) => {
      const player = await current(sql, req);
      if (!player?.owner) throw new Denied();
      const [row] = await sql<
        { id: string; expires_at: string | Date }[]
      >`insert into invitations(issuer,digest,kind,remaining,expires_at) values(${player.id},${digest(token)},'club',1,now()+interval '24 hours') returning id,expires_at`;
      return ok(
        issued.parse({
          id: row?.id,
          token,
          expiresAt: row && new Date(row.expires_at).toISOString(),
        }),
      );
    });
  });
  app.delete("/api/v1/invitations/:id", limited, async (req, res) => {
    const parsed = inviteId.safeParse(req.params);
    if (!parsed.success) return fail(res, 400, "INVALID");
    return transaction(db, async (sql) => {
      const player = await current(sql, req);
      if (!player?.owner) throw new Denied();
      await sql`update invitations set revoked_at=now() where id=${parsed.data.id} and kind='club' and revoked_at is null`;
      return ok({ revoked: true });
    });
  });
  return app;
}
