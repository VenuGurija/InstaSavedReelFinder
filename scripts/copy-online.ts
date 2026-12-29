// Copies the reels in the Docker database to the online one in .env.local. Safe to run again.
import { connect } from "../src/db";
import { applyMigrations, dockerUrl, onlineUrl } from "../src/db/local";
import { copyLibrary } from "../src/lib/copy-library";

try {
  const target = onlineUrl();
  if (!target) throw new Error("Add DATABASE_URL (from Neon) to .env.local first.");
  const source = await dockerUrl();
  await applyMigrations(target);
  const from = connect(source, 1);
  const to = connect(target, 1);
  try {
    const { copied, skipped } = await copyLibrary(from, to);
    console.log(`${copied} copied, ${skipped} already online.`);
  } finally {
    await Promise.all([from.$client.end(), to.$client.end()]);
  }
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
