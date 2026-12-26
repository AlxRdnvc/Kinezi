import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { z } from "zod";

const folder = fileURLToPath(new URL("../drizzle/", import.meta.url));
const localSocket = fileURLToPath(new URL("../../../.tools/pg/run", import.meta.url));

export function databaseConfig(env: NodeJS.ProcessEnv) {
  if (env.KINEZI_LOCAL_DB === "1") {
    if (env.NODE_ENV === "production" || env.DATABASE_URL)
      throw Error("Invalid local database mode");
    return { host: localSocket, port: 5432, username: "kinezi", database: "postgres" };
  }
  const parsed = z.url({ protocol: /^postgres(ql)?$/ }).safeParse(env.DATABASE_URL);
  if (!parsed.success) throw Error("Missing or invalid DATABASE_URL");
  const url = new URL(parsed.data);
  if (!url.username || url.pathname.length < 2 || !url.hostname || url.search || url.hash)
    throw Error("Invalid database configuration");
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  return {
    host: url.hostname,
    port: Number(url.port || 5432),
    username: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)),
    ssl: env.NODE_ENV === "production" || !local,
  };
}
export function openDatabase(env: NodeJS.ProcessEnv, schema = "public") {
  if (!/^(public|trial|online_test|test_[a-f0-9]{32})$/.test(schema)) throw Error("Invalid schema");
  return postgres({
    ...databaseConfig(env),
    max: 6,
    connect_timeout: 5,
    onnotice: () => {},
    connection: { search_path: schema },
  });
}
export type Database = ReturnType<typeof openDatabase>;
export async function migrateDatabase(db: Database, schema = "public") {
  await migrate(drizzle(db), {
    migrationsFolder: folder,
    migrationsSchema: schema === "public" ? "drizzle" : schema,
  });
}

// postgres.js 3.4.8 declares TransactionSql via Omit, which erases both
// tagged-template overloads. Use the scoped client for queries inside work.
export function transaction<T>(db: Database, work: (query: Database) => Promise<T>) {
  return db.begin((sql) => work(sql as unknown as Database));
}
