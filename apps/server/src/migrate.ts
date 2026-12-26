import { openDatabase, migrateDatabase } from "./db.ts";
const db = openDatabase(process.env);
try {
  await migrateDatabase(db);
  console.log("Database migrations applied.");
} catch {
  console.error("Database migration failed. Check database availability and permissions.");
  process.exitCode = 1;
} finally {
  await db.end();
}
