import { expect, test } from "vitest";
import { releaseSettings } from "../src/release.ts";

const env = {
  NODE_ENV: "production",
  PORT: "8080",
  APP_ORIGIN: "https://club.invalid",
  DATABASE_URL: "postgresql://app:fixture@db.invalid/club",
};
test("production requires one canonical origin and rejects trial configuration", () => {
  expect(releaseSettings(env)).toEqual({ origin: env.APP_ORIGIN, port: 8080, setup: undefined });
  for (const change of [
    { NODE_ENV: "development" },
    { APP_ORIGIN: "http://club.invalid" },
    { APP_ORIGIN: "https://club.invalid/path" },
    { PORT: "65536" },
    { DATABASE_URL: "postgres://app@db.invalid/club" },
    { KINEZI_OWNER_TOKEN: "short" },
    { KINEZI_LOCAL_DB: "1" },
    { KINEZI_DEV_PORT: "5194" },
    { KINEZI_TRIAL_SCHEMA: "trial" },
    { KINEZI_SAVED_TRIAL: "1" },
  ]) {
    expect(() => releaseSettings({ ...env, ...change })).toThrow();
  }
});

test("only Render can default to its canonical public URL", () => {
  const settings = {
    ...env,
    APP_ORIGIN: undefined,
    RENDER_EXTERNAL_URL: "https://demo.onrender.com",
  };
  expect(() => releaseSettings(settings)).toThrow();
  const hosted = { ...settings, RENDER: "true" };
  expect(releaseSettings(hosted).origin).toBe(settings.RENDER_EXTERNAL_URL);
  expect(releaseSettings({ ...hosted, APP_ORIGIN: env.APP_ORIGIN }).origin).toBe(env.APP_ORIGIN);
  expect(() =>
    releaseSettings({ ...hosted, RENDER_EXTERNAL_URL: "http://demo.onrender.com" }),
  ).toThrow();
});
