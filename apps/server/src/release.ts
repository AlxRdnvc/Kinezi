import { readdir, readFile } from "node:fs/promises";
import { type Database, databaseConfig } from "./db.ts";
import { clubApp } from "./identity.ts";

export function releaseSettings(env: NodeJS.ProcessEnv) {
  if (
    env.NODE_ENV !== "production" ||
    env.KINEZI_LOCAL_DB ||
    env.KINEZI_DEV_PORT ||
    env.KINEZI_SAVED_TRIAL ||
    env.KINEZI_TRIAL_SCHEMA
  )
    throw Error("Invalid release mode");
  const origin = env.APP_ORIGIN ?? (env.RENDER === "true" ? env.RENDER_EXTERNAL_URL : undefined);
  if (!origin || !URL.canParse(origin)) throw Error("Invalid APP_ORIGIN");
  const url = new URL(origin);
  if (url.origin !== origin || url.protocol !== "https:")
    throw Error("Expected canonical HTTPS APP_ORIGIN");
  const port = Number(env.PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error("Invalid PORT");
  const database = databaseConfig(env);
  if (!("password" in database) || !database.password || !database.ssl)
    throw Error("Invalid release database");
  return { origin, port };
}

const root = new URL("../../web/dist/club/", import.meta.url);
export async function verifyClient(dir = root) {
  const required = new Set([
    "index.html",
    "sw.js",
    "manifest.webmanifest",
    "club.svg",
    "icon-180.png",
    "icon-192.png",
    "icon-512.png",
  ]);
  const bundles = new Set<string>();
  for (const entry of await readdir(dir, { withFileTypes: true, recursive: true })) {
    const path = entry.parentPath.endsWith("/assets") ? `assets/${entry.name}` : entry.name;
    if (entry.isDirectory() && path === "assets") continue;
    if (!entry.isFile()) throw Error("Unexpected client entry");
    if (!required.delete(path)) {
      if (!/^assets\/index-[\w-]+\.(js|css)$/.test(path)) throw Error("Unexpected client file");
      bundles.add(path);
    }
    if (path.endsWith(".png")) continue;
    const text = await readFile(new URL(path, dir), "utf8");
    if (
      /\/dev\/join|kinezi:trial|sessionStorage|Lokalna igra · 3 mesta|Igra na smenu|Igraj protiv dva računarska protivnika|Local multiplayer|Pass & play|Play against two computer players|KINEZI_OWNER_TOKEN|DATABASE_URL|postgres(?:ql)?:\/\/|sourceMappingURL|__FILES__|__BUILD__|BEGIN PRIVATE KEY/.test(
        text,
      )
    )
      throw Error("Invalid release content");
  }
  const html = await readFile(new URL("index.html", dir), "utf8");
  const worker = await readFile(new URL("sw.js", dir), "utf8");
  if (
    required.size ||
    bundles.size !== 2 ||
    !html.includes("/manifest.webmanifest") ||
    ![...bundles].some((p) => p.endsWith(".js")) ||
    ![...bundles].some((p) => p.endsWith(".css")) ||
    [...bundles].some((p) => !html.includes(p) || !worker.includes(p))
  )
    throw Error("Incomplete release");
}

export async function releaseApp(db: Database, config: ReturnType<typeof releaseSettings>) {
  await verifyClient();
  const app = await clubApp(db, config.origin);
  app.get("/healthz", async () => ({ ok: true }));
  return app;
}
