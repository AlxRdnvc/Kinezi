import { spawn } from "node:child_process";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { createConnection, createServer } from "node:net";
import { resolve } from "node:path";
import { migrateDatabase, openDatabase } from "./db.ts";
import { secret } from "./identity.ts";
import { releaseApp, verifyClient } from "./release.ts";

if (
  process.env.NODE_ENV === "production" ||
  process.env.KINEZI_LOCAL_DB !== "1" ||
  process.env.DATABASE_URL
)
  throw Error("Requires the private project database");
await verifyClient();
const dir = resolve(".tools/online");
await mkdir(dir, { recursive: true, mode: 0o700 });
const db = openDatabase(process.env, "online_test");
await migrateDatabase(db, "online_test");
const setup = (await db`select id from players where owner`).length ? undefined : secret();
const host = "127.0.0.1";
// Hold a dedicated ephemeral port before asking for a public origin. Never proxy another app.
let port = 0;
const gate = createServer((client) => {
  if (!port) {
    client.destroy();
    return;
  }
  const upstream = createConnection({ host, port });
  client.on("error", () => upstream.destroy()).on("close", () => upstream.destroy());
  upstream.on("error", () => client.destroy()).on("close", () => client.destroy());
  client.pipe(upstream).pipe(client);
});
await new Promise<void>((done, reject) => gate.once("error", reject).listen(0, host, done));
const address = gate.address();
if (!address || typeof address === "string") throw Error("No preview listener");
const tunnel = spawn(
  resolve(".tools/tunnel/cloudflared"),
  ["tunnel", "--no-autoupdate", "--protocol", "http2", "--url", `http://${host}:${address.port}`],
  {
    env: { HOME: dir, PATH: process.env.PATH },
    stdio: ["ignore", "ignore", "pipe"],
  },
);
let app: Awaited<ReturnType<typeof releaseApp>> | undefined;
let closing = false;
async function stop() {
  if (closing) return;
  closing = true;
  port = 0;
  gate.close();
  tunnel.kill("SIGTERM");
  await app?.close();
  await db.end({ timeout: 5 });
}
process.once("SIGTERM", stop);
process.once("SIGINT", stop);
tunnel.on("exit", () => {
  if (!closing) {
    console.error("Tunnel stopped.");
    process.exitCode = 1;
    void stop();
  }
});
try {
  const origin = await new Promise<string>((done, reject) => {
    const timer = setTimeout(() => reject(Error("Tunnel timeout")), 45000);
    const failed = () => {
      clearTimeout(timer);
      reject(Error("Tunnel failed"));
    };
    tunnel.once("error", failed).once("exit", failed);
    let tail = "";
    tunnel.stderr.on("data", (chunk: Buffer) => {
      tail = (tail + chunk.toString()).slice(-4096);
      const url = tail.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com(?=\s|\|)/)?.[0];
      if (url) {
        clearTimeout(timer);
        done(url);
      }
      if (/ERR |error requesting/i.test(chunk.toString()))
        console.error("Tunnel connection error.");
    });
  });
  app = await releaseApp(db, { origin, port: 0, setup });
  await app.listen({ host, port: 0 });
  const bound = app.server.address();
  if (!bound || typeof bound === "string" || closing) throw Error("No club listener");
  port = bound.port;
  const temp = resolve(dir, crypto.randomUUID());
  await writeFile(
    temp,
    `<!doctype html><meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width"><title>KINEZI</title><a href="${origin}/${setup ? `#invite=${setup}` : ""}">Open KINEZI</a>`,
    { flag: "wx", mode: 0o600 },
  );
  await rename(temp, resolve(dir, "owner.html"));
  console.log(`Online test: ${origin}/`);
  console.log("Open .tools/online/owner.html privately. Stop with Ctrl+C.");
} catch {
  console.error("Online test unavailable. Check the tunnel and database.");
  await stop();
  process.exitCode = 1;
}
