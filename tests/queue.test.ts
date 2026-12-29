// Uses a separate database inside the local Docker Postgres. Needs `npm run db` or `npm run dev` first.
import { createServer } from "node:net";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { connect, type Db } from "../src/db";
import { applyMigrations, databaseUrl } from "../src/db/local";
import { folders, reels } from "../src/db/schema";
import { freePort } from "../src/lib/ports";
import type { ProcessedReel } from "../src/lib/process-reel";
import { addReel, claimNext, runQueue, type Processor } from "../src/lib/queue";

let db: Db;
const ref = (shortcode: string) => ({ shortcode, url: `https://www.instagram.com/reel/${shortcode}/` });
const processAs = (folder: string): Processor => async (r) =>
  ({
    ...r, folder, title: "T", summary: "S", tags: ["a"], mentions: [], onScreenText: "", author: "me", caption: "",
    transcript: "", durationSeconds: 5, thumbnail: Buffer.from([1, 2]), embedding: Array(1536).fill(0.1),
    source: "test", usage: { input: 0, output: 0 },
  }) satisfies ProcessedReel;
const statuses = async () =>
  (await db.select({ s: reels.status, a: reels.attempts }).from(reels).orderBy(reels.id)).map((r) => [r.s, r.a]);

beforeAll(async () => {
  const url = new URL(await databaseUrl());
  if (url.hostname !== "127.0.0.1") throw new Error("Refusing to run tests against a non-local database");
  const admin = connect(url.href, 1);
  await admin.execute(sql`drop database if exists reels_test`);
  await admin.execute(sql`create database reels_test`);
  await admin.$client.end();
  url.pathname = "/reels_test";
  await applyMigrations(url.href);
  db = connect(url.href);
}, 60_000);
afterAll(() => db?.$client.end());
beforeEach(async () => {
  await db.execute(sql`truncate reels, folders restart identity`);
});

describe("queue", () => {
  it("does not save the same reel twice", async () => {
    expect(await addReel(db, ref("AAAAA"))).toBe(true);
    expect(await addReel(db, ref("AAAAA"))).toBe(false);
  });

  it("gives each reel to only one of several workers", async () => {
    for (const s of ["AAAAA", "BBBBB", "CCCCC"]) await addReel(db, ref(s));
    const claimed = await Promise.all(Array.from({ length: 5 }, () => claimNext(db)));
    const ids = claimed.flatMap((r) => (r ? [r.id] : []));
    expect(new Set(ids).size).toBe(ids.length);
    while (await claimNext(db)) ids.push(0);
    expect(ids).toHaveLength(3);
  });

  it("stores results and reuses folders", async () => {
    await addReel(db, ref("AAAAA"));
    await runQueue(db, processAs("Cooking"));
    await addReel(db, ref("BBBBB"));
    expect(await runQueue(db, processAs("cooking"))).toEqual({ ready: 1, failed: 0 });
    expect((await db.select().from(folders)).map((f) => f.name)).toEqual(["Cooking"]);
    expect((await db.select().from(reels))[0]!.thumbnail).toEqual(Buffer.from([1, 2]));
  });

  it("tries a failing reel once per run, then asks for help after three runs", async () => {
    await addReel(db, ref("AAAAA"));
    const fail: Processor = async () => { throw new Error("blocked"); };
    for (const expected of [["pending", 1], ["pending", 2], ["needs_help", 3]]) {
      await runQueue(db, fail);
      expect(await statuses()).toEqual([expected]);
    }
  });

  it("stops on an OpenAI account problem without using up attempts", async () => {
    await addReel(db, ref("AAAAA"));
    await addReel(db, ref("BBBBB"));
    await expect(
      runQueue(db, async () => { throw Object.assign(new Error("bad key"), { status: 401 }); }),
    ).rejects.toThrow(/account problem/);
    expect(await statuses()).toEqual([["pending", 0], ["pending", 0]]);
  });

  it("recovers a reel from a crashed worker only after the claim expires", async () => {
    await addReel(db, ref("AAAAA"));
    const reel = await claimNext(db);
    expect(await claimNext(db)).toBeUndefined();
    await db.update(reels).set({ claimedAt: sql`now() - interval '20 minutes'` }).where(eq(reels.id, reel!.id));
    expect((await claimNext(db))?.id).toBe(reel!.id);
  });
});

describe("freePort", () => {
  it("skips a busy port", async () => {
    const first = await freePort(43_000);
    const server = createServer().listen(first, "0.0.0.0");
    await new Promise((r) => server.once("listening", r));
    expect(await freePort(first)).toBeGreaterThan(first);
    server.close();
  });
});
