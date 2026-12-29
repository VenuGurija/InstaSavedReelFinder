// Brings the database up to date. Vercel runs this before each production build.
import { applyMigrations, databaseUrl } from "../src/db/local";

// Preview builds share the live database, so unreleased changes must not alter it.
if (process.env.VERCEL && process.env.VERCEL_ENV !== "production") {
  console.log("Preview build: database left unchanged.");
} else if (process.env.VERCEL && !process.env.DATABASE_URL) {
  console.error("DATABASE_URL is missing. Add it in Vercel under Settings > Environment Variables, then redeploy.");
  process.exitCode = 1;
} else {
  await applyMigrations(await databaseUrl());
  console.log("Database is up to date.");
}
