import { expect, test } from "vitest";
import { databaseConfig } from "../src/db.ts";
test("reject absent settings, unsafe URL options and production trial settings", () => {
  for (const env of [
    {},
    { DATABASE_URL: "http://example.org" },
    { DATABASE_URL: "postgres://a@host/db?ssl=false" },
    { KINEZI_LOCAL_DB: "1", NODE_ENV: "production" },
  ])
    expect(() => databaseConfig(env)).toThrow();
  expect(databaseConfig({ DATABASE_URL: "postgresql://user@db.example.org/club" })).toMatchObject({
    ssl: true,
  });
});
