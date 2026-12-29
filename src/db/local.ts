import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { run } from "../lib/run";
import { connect } from "./index";

export function readEnvFile(): Record<string, string> {
  try {
    return parse(readFileSync(".env.local"));
  } catch {
    return {};
  }
}

/** DATABASE_URL if set (hosted), otherwise the Docker database on whichever port it was given. */
export async function databaseUrl(): Promise<string> {
  const configured = process.env.DATABASE_URL || readEnvFile().DATABASE_URL;
  if (configured) return configured;
  const address = await run("docker", ["compose", "port", "db", "5432"], 20_000).catch(() => "");
  const port = /:(\d+)\s*$/.exec(address)?.[1];
  if (!port || port === "0") throw new Error("The local database is not running. Start it with: npm run dev");
  return `postgres://reels:reels@127.0.0.1:${port}/reels`;
}

export async function applyMigrations(url: string): Promise<void> {
  const database = connect(url, 1);
  try {
    await migrate(database, { migrationsFolder: "drizzle" });
  } finally {
    await database.$client.end();
  }
}
