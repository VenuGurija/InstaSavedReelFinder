import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";

export type Db = PostgresJsDatabase & { $client: postgres.Sql };

export function connect(url: string, max = 5): Db {
  const { hostname } = new URL(url);
  const local = hostname === "127.0.0.1" || hostname === "localhost";
  const client = postgres(url, {
    max,
    onnotice: () => {},
    // Close idle connections, so the free online database can go to sleep.
    idle_timeout: 20,
    // Online, also check that the server really is the database host.
    ssl: local ? false : "verify-full",
    // Neon's pooled address shares connections, which does not mix with named prepared statements.
    prepare: !hostname.includes("-pooler"),
  });
  return drizzle({ client });
}

// Kept on globalThis so the dev server does not open new connections on every code reload.
const store = globalThis as { reelDb?: Db };

export function db(): Db {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is missing. Start the app with: npm run dev");
  return (store.reelDb ??= connect(process.env.DATABASE_URL));
}
