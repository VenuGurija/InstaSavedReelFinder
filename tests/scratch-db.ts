import { sql } from "drizzle-orm";
import { connect, type Db } from "../src/db";
import { applyMigrations, databaseUrl } from "../src/db/local";

/** Creates an empty database next to the real one, so tests never touch saved reels. */
export async function scratchDatabase(name: `reels_test_${string}`): Promise<Db> {
  const url = new URL(await databaseUrl());
  if (url.hostname !== "127.0.0.1") throw new Error("Refusing to run tests against a non-local database");
  const admin = connect(url.href, 1);
  try {
    await admin.execute(sql`drop database if exists ${sql.identifier(name)} with (force)`);
    await admin.execute(sql`create database ${sql.identifier(name)}`);
  } finally {
    await admin.$client.end();
  }
  url.pathname = `/${name}`;
  await applyMigrations(url.href);
  return connect(url.href);
}
