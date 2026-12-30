// Processes every pending reel, then exits. Run with: npm run worker
import { appendFileSync, statSync, truncateSync } from "node:fs";
import { connect } from "../src/db";
import { applyMigrations, databaseUrl, readEnvFile } from "../src/db/local";

// The file wins over inherited settings, which may be older when the web app starts this. Blank lines are ignored.
for (const [name, value] of Object.entries(readEnvFile())) if (value) process.env[name] = value;
// Loaded after the settings above, because they read them on import.
const { processReel } = await import("../src/lib/process-reel");
const { runQueue } = await import("../src/lib/queue");

// The scheduled task has no window, so it writes to a file instead.
const toFile = process.argv.includes("--log");
if (toFile && (statSync("worker.log", { throwIfNoEntry: false })?.size ?? 0) > 1_000_000) truncateSync("worker.log");
const log = (line: string) => {
  const text = `${new Date().toLocaleString()}  ${line}`;
  if (toFile) appendFileSync("worker.log", `${text}\n`);
  else console.log(text);
};

try {
  // Checked first, so a missing key does not use up a reel's attempts.
  if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is missing in .env.local");
  const url = await databaseUrl();
  // This PC may have newer code than the website, so it cannot rely on the website's deploy having done this.
  await applyMigrations(url);
  const db = connect(url, 1);
  try {
    const { ready, failed } = await runQueue(db, processReel, log);
    log(`Done. ${ready} ready, ${failed} failed.`);
  } finally {
    await db.$client.end();
  }
} catch (error) {
  log((error as Error).message);
  process.exitCode = 1;
}
