import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { migrateDatabase, openDatabase } from "../apps/server/src/db.ts";
import { secret } from "../apps/server/src/identity.ts";
import { releaseApp, releaseSettings } from "../apps/server/src/release.ts";

test("release serves only the club, requires initial setup and reopens without the owner token", async () => {
  const schema = `test_${randomUUID().replaceAll("-", "")}`;
  const db = openDatabase(process.env, schema);
  const host = "club.invalid";
  const origin = `https://${host}`;
  const config = releaseSettings({
    NODE_ENV: "production",
    PORT: "8080",
    APP_ORIGIN: origin,
    DATABASE_URL: "postgresql://app:fixture@db.invalid/club",
  });
  try {
    await migrateDatabase(db, schema);
    await assert.rejects(releaseApp(db, config), /Missing owner setup/);
    const invite = secret();
    const app = await releaseApp(db, { ...config, setup: invite });
    try {
      const headers = { host, origin };
      const health = await app.inject({ url: "/healthz", headers });
      assert.deepEqual(health.json(), { ok: true });
      assert.equal(
        (await app.inject({ url: "/healthz", headers: { host: "wrong.invalid" } })).statusCode,
        403,
      );
      const home = await app.inject({ url: "/", headers });
      assert.equal(home.statusCode, 200);
      assert(!home.body.includes(invite));
      assert.match(home.body, /manifest.webmanifest/);
      for (const url of [
        "/dev/join",
        "/src/main.tsx",
        "/.env",
        "/owner.html",
        "/network/index.html",
        "/local/index.html",
      ]) {
        const response = await app.inject({
          url,
          method: url === "/dev/join" ? "POST" : "GET",
          headers,
        });
        assert.equal(response.statusCode, 404);
      }
      const create = (source: string) =>
        app.inject({
          url: "/api/v1/profiles",
          method: "POST",
          headers: { host, origin: source },
          payload: { name: "Owner", invite },
        });
      assert.equal((await create("https://wrong.invalid")).statusCode, 403);
      const owner = await create(origin);
      assert.equal(owner.statusCode, 200);
      assert(owner.cookies[0]?.secure && owner.cookies[0].httpOnly);
      assert.equal(owner.json().data.player.owner, true);
      assert.equal((await create(origin)).statusCode, 403);
    } finally {
      await app.close();
    }
    const reopened = await releaseApp(db, config);
    try {
      assert.equal(
        (await reopened.inject({ url: "/api/v1/me", headers: { host } })).statusCode,
        401,
      );
    } finally {
      await reopened.close();
    }
  } finally {
    try {
      await db`drop schema if exists ${db(schema)} cascade`;
    } finally {
      await db.end();
    }
  }
});
