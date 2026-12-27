import { openDatabase, migrateDatabase } from "./db.ts";
import { clubApp } from "./identity.ts";

if (process.env.NODE_ENV === "production" || process.env.KINEZI_LOCAL_DB !== "1")
  throw Error("Local club only");
const db = openDatabase(process.env);
await migrateDatabase(db);
const origin = "http://127.0.0.1:5194";
const app = await clubApp(db, origin);
await app.listen({ host: "127.0.0.1", port: 5194 });
console.log(`Local club at ${origin}`);
