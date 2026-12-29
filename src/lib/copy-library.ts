import { asc, eq } from "drizzle-orm";
import type { Db } from "../db";
import { folders, reels } from "../db/schema";
import { sameFolder } from "./folders";
import { lockFolders } from "./library";

/** Copies reels that the target does not have yet, with their folders. Changes nothing in the source. */
export async function copyLibrary(from: Db, to: Db): Promise<{ copied: number; skipped: number }> {
  const names = new Map((await from.select().from(folders)).map((f) => [f.id, f.name]));
  const ids = await from.select({ id: reels.id }).from(reels).orderBy(asc(reels.id));
  let copied = 0;
  // One at a time, because each carries its picture.
  for (const { id } of ids) {
    const [reel] = await from.select().from(reels).where(eq(reels.id, id));
    if (!reel) continue;
    const { id: _id, folderId, claimedAt: _claimedAt, ...values } = reel;
    const status = values.status === "processing" ? "pending" : values.status;
    copied += await to.transaction(async (tx) => {
      await lockFolders(tx);
      const [known] = await tx.select({ id: reels.id }).from(reels).where(eq(reels.shortcode, reel.shortcode));
      if (known) return 0;
      const name = folderId === null ? undefined : names.get(folderId);
      let folder = name && (await tx.select().from(folders)).find((f) => sameFolder(f.name, name));
      if (name && !folder) [folder] = await tx.insert(folders).values({ name }).returning();
      await tx.insert(reels).values({ ...values, status, folderId: folder ? folder.id : null });
      return 1;
    });
  }
  return { copied, skipped: ids.length - copied };
}
