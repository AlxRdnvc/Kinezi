import { writeFile, rename, mkdir } from "node:fs/promises";
import { openDatabase, migrateDatabase } from "./db.ts";
import { clubApp, secret } from "./identity.ts";

if (process.env.NODE_ENV === "production" || process.env.KINEZI_LOCAL_DB !== "1")
  throw Error("Local club only");
const db = openDatabase(process.env);
await migrateDatabase(db);
const origin = "http://127.0.0.1:5194";
const setup = (await db`select id from players where owner`).length ? undefined : secret();
const app = await clubApp(db, origin, setup);
await app.listen({ host: "127.0.0.1", port: 5194 });
if (setup) {
  const dir = new URL("../../../.tools/club/", import.meta.url);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const temp = new URL(`${crypto.randomUUID()}.html`, dir);
  await writeFile(
    temp,
    `<!doctype html><meta name="referrer" content="no-referrer"><a href="${origin}/#invite=${setup}">KINEZI</a>`,
    { flag: "wx", mode: 0o600 },
  );
  await rename(temp, new URL("owner.html", dir));
  console.log("Open .tools/club/owner.html to create the owner profile within one hour.");
}
console.log(`Local club at ${origin}`);
