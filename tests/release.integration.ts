import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { migrateDatabase, openDatabase } from "../apps/server/src/db.ts";

import { releaseApp, releaseSettings } from "../apps/server/src/release.ts";

test("release serves only the club, supports name-only entry and restarts", async () => {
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
    const app = await releaseApp(db, config);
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
      assert.match(home.body, /sr-Latn/);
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
          url: "/api/v1/login",
          method: "POST",
          headers: { host, origin: source },
          payload: { name: "Cole" },
        });
      assert.equal((await create("https://wrong.invalid")).statusCode, 403);
      const owner = await create(origin);
      assert.equal(owner.statusCode, 200);
      assert(owner.cookies[0]?.secure && owner.cookies[0].httpOnly);
      assert.equal(owner.json().data.name, "Cole");
      assert.equal((await create(origin)).json().data.id, owner.json().data.id);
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
