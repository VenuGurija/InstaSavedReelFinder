// Uses a scratch database inside the local Docker Postgres, and a stand-in for OpenAI.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Db } from "../src/db";
import { folders, reels } from "../src/db/schema";
import { mergeRankings, searchReels } from "../src/lib/search";
import { scratchDatabase } from "./scratch-db";

const axis = (i: number) => Array.from({ length: 1536 }, (_, n) => (n === i ? 1 : 0.001));
const offline = async () => Promise.reject(new Error("offline"));
let db: Db;

beforeAll(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  db = await scratchDatabase("reels_test_search");
  await db.insert(folders).values([{ name: "Cooking" }, { name: "Claude Animation" }]);
  await db.insert(reels).values([
    { shortcode: "a1", url: "a", status: "ready", folderId: 1, title: "Garlic noodles", tags: ["pasta"], embedding: axis(0) },
    { shortcode: "a2", url: "b", status: "ready", folderId: 2, title: "Logo motion", tags: ["svg"], embedding: axis(1) },
    { shortcode: "a3", url: "c", status: "pending", title: "Garlic bread", embedding: axis(0) },
  ]);
}, 60_000);
afterAll(() => db?.$client.end());

describe("searchReels", () => {
  it("offers the closest reel first and never one that is still pending", async () => {
    const pick = vi.fn(async (_q: string, c: { id: number }[]) => c.map((x) => x.id));
    expect(await searchReels(db, "dinner", { embed: async () => axis(0), pick })).toEqual({ ids: [1, 2], checked: true });
  });
  it("keeps only real matches and ignores ids the model made up", async () => {
    const ai = { embed: async () => axis(0), pick: async () => [99, 2, 2] };
    expect((await searchReels(db, "logo", ai)).ids).toEqual([2]);
  });
  it("can return nothing", async () => {
    expect(await searchReels(db, "car repair", { embed: async () => axis(5), pick: async () => [] })).toEqual({
      ids: [], checked: true,
    });
  });
  it("falls back to keywords, including folder names, when OpenAI is down", async () => {
    const down = { embed: offline, pick: offline };
    expect(await searchReels(db, "show me animation with claude", down)).toEqual({ ids: [2], checked: false });
    expect(await searchReels(db, "car repair", down)).toEqual({ ids: [], checked: false });
  });
  it.each(["", "   ", "the", "'; drop table reels; --", "a & | ! ( :*", "🍝"])("survives %j", async (query) => {
    await expect(searchReels(db, query, { embed: offline, pick: offline })).resolves.toMatchObject({ ids: [] });
  });
});

it("mergeRankings favours items ranked well in both lists", () => {
  expect(mergeRankings([[1, 2, 3], [2, 4]])[0]).toBe(2);
  expect(mergeRankings([[], []])).toEqual([]);
});
