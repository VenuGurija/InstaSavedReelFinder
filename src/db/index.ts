import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";

export type Db = PostgresJsDatabase & { $client: postgres.Sql };

export function connect(url: string, max = 5): Db {
  return drizzle({ client: postgres(url, { max, onnotice: () => {} }) });
}

// Kept on globalThis so the dev server does not open new connections on every code reload.
const store = globalThis as { reelDb?: Db };

export function db(): Db {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is missing. Start the app with: npm run dev");
  return (store.reelDb ??= connect(process.env.DATABASE_URL));
}
