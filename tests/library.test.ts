// Uses a scratch database inside the local Docker Postgres.
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "../src/db";
import { folders, reels } from "../src/db/schema";
import { createFolder, deleteEmptyFolder, deleteReel, mergeFolder, moveReel, supplyManually, updateFolder } from "../src/lib/library";
import type { ManualInput, ProcessedReel } from "../src/lib/process-reel";
import { runQueue, type Processor } from "../src/lib/queue";
import { scratchDatabase } from "./scratch-db";

let db: Db;
const renameFolder = (d: Db, id: number, name: string) => updateFolder(d, id, name, "");
const COOKING = 1, CLAUDE = 2;
const names = async () => (await db.select().from(folders).orderBy(folders.id)).map((f) => f.name);
const reel = async (id: number) => (await db.select().from(reels).where(eq(reels.id, id)))[0]!;
const result = (folder: string): ProcessedReel => ({
  shortcode: "x", url: "x", folder, title: "T", summary: "S", tags: [], mentions: [], onScreenText: "", author: "",
  caption: "", transcript: null, durationSeconds: null, thumbnail: null, embedding: Array(1536).fill(0.1),
  source: "test", usage: { input: 0, output: 0 },
});

beforeAll(async () => {
  db = await scratchDatabase("reels_test_library");
}, 60_000);
afterAll(() => db?.$client.end());
beforeEach(async () => {
  await db.execute(sql`truncate reels, folders, folder_aliases restart identity`);
  await db.insert(folders).values([{ name: "Cooking" }, { name: "Claude Animation" }]);
  await db.insert(reels).values([
    { shortcode: "r1", url: "1", status: "ready", folderId: COOKING },
    { shortcode: "r2", url: "2", status: "ready", folderId: COOKING },
    { shortcode: "r3", url: "3", status: "ready", folderId: CLAUDE },
    { shortcode: "r4", url: "4", status: "needs_help", attempts: 3, error: "blocked" },
  ]);
});

describe("folders", () => {
  it("renames, including a change of case only", async () => {
    await renameFolder(db, COOKING, "Food Ideas");
    await renameFolder(db, CLAUDE, "claude animation");
    expect(await names()).toEqual(["Food Ideas", "claude animation"]);
  });
  it("refuses a long name or one already in use", async () => {
    await expect(renameFolder(db, COOKING, "one two three four")).rejects.toThrow(/3 words/);
    await expect(renameFolder(db, COOKING, "claude  ANIMATION")).rejects.toThrow(/already have "Claude Animation"/);
    await expect(renameFolder(db, 99, "Travel")).rejects.toThrow(/no longer exists/);
    expect(await names()).toEqual(["Cooking", "Claude Animation"]);
  });
  it("merges without losing reels", async () => {
    await mergeFolder(db, COOKING, CLAUDE);
    expect(await names()).toEqual(["Claude Animation"]);
    expect([(await reel(1)).folderId, (await reel(2)).folderId]).toEqual([CLAUDE, CLAUDE]);
    await expect(mergeFolder(db, CLAUDE, CLAUDE)).rejects.toThrow(/different/);
    await expect(mergeFolder(db, CLAUDE, 99)).rejects.toThrow(/no longer/);
    expect(await names()).toEqual(["Claude Animation"]);
  });
});

describe("folders set up by the owner", () => {
  it("keeps an empty one until it is deleted, and only deletes it when empty", async () => {
    const id = await createFolder(db, "Trufine", "Helps my powder business");
    await moveReel(db, 3, id);
    expect(await names()).toEqual(["Cooking", "Trufine"]);
    await expect(deleteEmptyFolder(db, id)).rejects.toThrow(/first/);
    await moveReel(db, 3, COOKING);
    expect(await names()).toEqual(["Cooking", "Trufine"]);
    await deleteEmptyFolder(db, id);
    expect(await names()).toEqual(["Cooking"]);
    await expect(createFolder(db, "cooking", "")).rejects.toThrow(/already have "Cooking"/);
    await expect(createFolder(db, "Long", "x".repeat(601))).rejects.toThrow(/600/);
  });
  it("shows the AI descriptions and hand-made corrections", async () => {
    const id = await createFolder(db, "Trufine", "Helps my powder business");
    await db.update(reels).set({ title: "Sales bot", tags: ["ai"], aiFolder: "AI Tools" }).where(eq(reels.id, 1));
    await db.update(reels).set({ title: "Pasta", aiFolder: "Cooking", folderLocked: true }).where(eq(reels.id, 2));
    await moveReel(db, 1, id);
    await supplyManually(db, 4, "x", null);
    let seen: unknown;
    await runQueue(db, async (_ref, filing) => ((seen = filing), result("Travel")));
    expect(seen).toEqual({
      folders: [
        { name: "Cooking", description: "" },
        { name: "Claude Animation", description: "" },
        { name: "Trufine", description: "Helps my powder business" },
      ],
      corrections: [{ reel: "Sales bot (ai)", suggested: "AI Tools", chosen: "Trufine" }],
    });
  });
});

describe("learning from renames and merges", () => {
  const fileOne = async (folder: string) => {
    await db.update(reels).set({ status: "pending", attempts: 0, folderId: null, folderLocked: false }).where(eq(reels.id, 4));
    await runQueue(db, async () => result(folder));
    return (await db.select({ n: folders.name }).from(reels).innerJoin(folders, eq(folders.id, reels.folderId)).where(eq(reels.id, 4)))[0]?.n;
  };
  it("files under the new name when the AI suggests an old one", async () => {
    await renameFolder(db, COOKING, "Recipes");
    await renameFolder(db, COOKING, "Food Ideas");
    expect(await fileOne("cooking")).toBe("Food Ideas");
    expect(await fileOne("Recipes")).toBe("Food Ideas");
    await mergeFolder(db, COOKING, CLAUDE);
    expect(await fileOne("Cooking")).toBe("Claude Animation");
    expect(await fileOne("Food Ideas")).toBe("Claude Animation");
  });
  it("stops redirecting once the owner uses the old name again", async () => {
    await renameFolder(db, COOKING, "Recipes");
    await createFolder(db, "Cooking", "");
    expect(await fileOne("Cooking")).toBe("Cooking");
  });
});

describe("reels", () => {
  it("moves to an existing or new folder, and removes a folder left empty", async () => {
    await moveReel(db, 1, CLAUDE);
    expect(await names()).toEqual(["Cooking", "Claude Animation"]);
    await moveReel(db, 2, "Quick Dinners");
    expect(await names()).toEqual(["Claude Animation", "Quick Dinners"]);
    expect(await moveReel(db, 1, "quick dinners")).toBe((await reel(2)).folderId);
    await expect(moveReel(db, 1, 99)).rejects.toThrow(/no longer/);
  });
  it("keeps the folder when moving a reel to where it already is", async () => {
    await moveReel(db, 3, CLAUDE);
    expect(await names()).toEqual(["Cooking", "Claude Animation"]);
  });
  it("deletes", async () => {
    await deleteReel(db, 3);
    expect(await names()).toEqual(["Cooking"]);
    await deleteReel(db, 99);
  });
  it("never lets the worker undo a manual move", async () => {
    await moveReel(db, 1, CLAUDE);
    await db.update(reels).set({ status: "pending" }).where(eq(reels.id, 1));
    await runQueue(db, async () => result("Cooking"));
    expect(await reel(1)).toMatchObject({ status: "ready", folderId: CLAUDE });
  });
  it("reads a blocked reel from what the owner supplied, then clears it", async () => {
    const video = Buffer.from([1, 2, 3]);
    await supplyManually(db, 4, "my caption", video);
    let seen: ManualInput | undefined;
    const process: Processor = async (_ref, _folders, manual) => ((seen = manual), result("Travel"));
    await runQueue(db, process);
    expect(seen).toEqual({ text: "my caption", video });
    expect(await reel(4)).toMatchObject({ status: "ready", manualText: null, manualVideo: null });
    await expect(supplyManually(db, 4, "again", null)).rejects.toThrow(/already sorted/);
  });
  it("copes with a reel deleted while it is being read", async () => {
    await supplyManually(db, 4, "x", null);
    await runQueue(db, async () => (await deleteReel(db, 4), result("Ghost")));
    expect(await names()).not.toContain("Ghost");
  });
});
