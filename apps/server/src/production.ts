import { openDatabase, type Database } from "./db.ts";
import { releaseSettings, releaseApp } from "./release.ts";

let db: Database | undefined;
try {
  const config = releaseSettings(process.env);
  db = openDatabase(process.env);
  const app = await releaseApp(db, config);
  await app.listen({ host: "0.0.0.0", port: config.port });
  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    try {
      await app.close();
    } finally {
      await db?.end({ timeout: 5 });
    }
  };
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
  console.log("Club ready.");
} catch {
  console.error(
    "Club startup failed. Check the build, server configuration, migrations and database access.",
  );
  await db?.end({ timeout: 5 });
  process.exitCode = 1;
}
