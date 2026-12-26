import { openDatabase } from "./db.ts";
import { backup, restoreBackup } from "./backup.ts";

const [operation, path] = process.argv.slice(2);
const secret = process.env.KINEZI_BACKUP_KEY;
if (!secret || !path?.endsWith(".kzb") || !["backup", "restore"].includes(operation ?? ""))
  throw Error("Provide KINEZI_BACKUP_KEY and a .kzb archive path");
const db = openDatabase(process.env);
try {
  if (operation === "backup") await backup(db, path, secret);
  else await restoreBackup(db, path, secret);
  console.log(operation === "backup" ? "Encrypted backup written." : "Restore committed.");
} catch {
  console.error(
    "Archive operation failed. Check the key, file, schema and database permissions. Restore requires an empty migrated destination.",
  );
  process.exitCode = 1;
} finally {
  await db.end();
}
