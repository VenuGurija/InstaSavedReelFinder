import { sql } from "drizzle-orm";
import { connect, type Db } from "../src/db";
import { applyMigrations, dockerUrl } from "../src/db/local";

/** Creates an empty database next to the real one, so tests never touch saved reels. */
export async function scratchDatabase(name: `reels_test_${string}`): Promise<Db> {
  // Always Docker, even when the app itself is set to use the online database.
  const url = new URL(await dockerUrl());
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
