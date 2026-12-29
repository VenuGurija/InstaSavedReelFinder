// Processes every pending reel, then exits. Run with: npm run worker
import { connect } from "../src/db";
import { databaseUrl, readEnvFile } from "../src/db/local";

// The file wins over inherited settings, which may be older when the web app starts this. Blank lines are ignored.
for (const [name, value] of Object.entries(readEnvFile())) if (value) process.env[name] = value;
// Loaded after the settings above, because they read them on import.
const { processReel } = await import("../src/lib/process-reel");
const { runQueue } = await import("../src/lib/queue");

const log = (line: string) => console.log(`${new Date().toLocaleString()}  ${line}`);

try {
  // Checked first, so a missing key does not use up a reel's attempts.
  if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is missing in .env.local");
  const db = connect(await databaseUrl(), 1);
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
