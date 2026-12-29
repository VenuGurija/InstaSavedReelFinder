// Starts the database and the web app, each on a free port. Run with: npm run dev
import { spawn } from "node:child_process";
import { applyMigrations, databaseUrl, onlineUrl } from "../src/db/local";
import { freePort } from "../src/lib/ports";
import { run } from "../src/lib/run";

try {
  if (onlineUrl()) {
    console.log("Using the online database from .env.local.");
  } else {
    const dockerUp = await run("docker", ["info"], 20_000).then(() => true, () => false);
    if (!dockerUp) {
      console.log("Starting Docker Desktop (this can take a minute)...");
      await run("docker", ["desktop", "start"], 180_000).catch(() => {
        throw new Error("Docker Desktop could not be started. Open it yourself, then run this again.");
      });
    }
    console.log("Starting the database...");
    await run("docker", ["compose", "up", "-d", "--wait"], 300_000);
  }
  const url = await databaseUrl();
  await applyMigrations(url);

  const port = await freePort(Number(process.env.PORT) || 3000);
  console.log(`\n  Open the app at http://localhost:${port}${onlineUrl() ? "" : `\n  Database port: ${new URL(url).port}`}\n`);
  // Only reachable from this PC, so REEL_FINDER_LOCAL turns the passcode off.
  const web = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-H", "localhost", "-p", String(port)], {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: url, REEL_FINDER_LOCAL: "1" },
  });
  web.on("exit", (code) => process.exit(code ?? 0));
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
