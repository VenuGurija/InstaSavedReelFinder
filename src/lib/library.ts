import { and, eq, inArray, ne, notExists, sql } from "drizzle-orm";
import type { Db } from "../db";
import { folders, reels } from "../db/schema";
import { checkFolderName, sameFolder } from "./folders";

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** A problem the owner can fix, safe to show as is. */
export class LibraryError extends Error {}

/** Folder changes run one at a time, so a folder is never removed while the worker is filing into it. */
export async function lockFolders(tx: Tx): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(727401)`);
}

async function removeIfEmpty(tx: Tx, folderId: number | null): Promise<void> {
  if (folderId === null) return;
  await tx
    .delete(folders)
    .where(
      and(eq(folders.id, folderId), notExists(tx.select({ id: reels.id }).from(reels).where(eq(reels.folderId, folderId)))),
    );
}

function validName(input: string): string {
  const result = checkFolderName(input);
  if ("problem" in result) throw new LibraryError(result.problem);
  return result.name;
}

export async function renameFolder(db: Db, id: number, input: string): Promise<void> {
  const name = validName(input);
  await db.transaction(async (tx) => {
    await lockFolders(tx);
    const others = await tx.select({ name: folders.name }).from(folders).where(ne(folders.id, id));
    const clash = others.find((f) => sameFolder(f.name, name));
    if (clash) throw new LibraryError(`You already have "${clash.name}". To combine them, merge this folder into it.`);
    const renamed = await tx.update(folders).set({ name }).where(eq(folders.id, id)).returning({ id: folders.id });
    if (renamed.length === 0) throw new LibraryError("This folder no longer exists.");
  });
}

/** Moves every reel into another folder and removes the emptied one. */
export async function mergeFolder(db: Db, fromId: number, intoId: number): Promise<void> {
  if (fromId === intoId) throw new LibraryError("Choose a different folder.");
  await db.transaction(async (tx) => {
    await lockFolders(tx);
    const found = await tx.select({ id: folders.id }).from(folders).where(inArray(folders.id, [fromId, intoId]));
    if (found.length !== 2) throw new LibraryError("One of these folders no longer exists.");
    await tx.update(reels).set({ folderId: intoId, folderLocked: true }).where(eq(reels.folderId, fromId));
    await tx.delete(folders).where(eq(folders.id, fromId));
  });
}

/** Moves a reel to an existing folder (by id) or a folder name, created if needed. Returns the folder's id. */
export async function moveReel(db: Db, reelId: number, target: number | string): Promise<number> {
  const name = typeof target === "string" ? validName(target) : null;
  return db.transaction(async (tx) => {
    await lockFolders(tx);
    const [reel] = await tx.select({ folderId: reels.folderId }).from(reels).where(eq(reels.id, reelId));
    if (!reel) throw new LibraryError("This reel no longer exists.");
    const all = await tx.select({ id: folders.id, name: folders.name }).from(folders);
    let folder = all.find((f) => (name === null ? f.id === target : sameFolder(f.name, name)));
    if (!folder && name !== null) {
      [folder] = await tx.insert(folders).values({ name }).returning({ id: folders.id, name: folders.name });
    }
    if (!folder) throw new LibraryError("That folder no longer exists.");
    await tx.update(reels).set({ folderId: folder.id, folderLocked: true }).where(eq(reels.id, reelId));
    if (reel.folderId !== folder.id) await removeIfEmpty(tx, reel.folderId);
    return folder.id;
  });
}

export async function deleteReel(db: Db, reelId: number): Promise<void> {
  await db.transaction(async (tx) => {
    await lockFolders(tx);
    const [gone] = await tx.delete(reels).where(eq(reels.id, reelId)).returning({ folderId: reels.folderId });
    if (gone) await removeIfEmpty(tx, gone.folderId);
  });
}

/** Queues a reel to be read from what the owner supplied instead of from Instagram. */
export async function supplyManually(db: Db, reelId: number, text: string, video: Buffer | null): Promise<void> {
  const updated = await db
    .update(reels)
    .set({ manualText: text, manualVideo: video, status: "pending", attempts: 0, error: null })
    .where(and(eq(reels.id, reelId), inArray(reels.status, ["pending", "needs_help"])))
    .returning({ id: reels.id });
  if (updated.length === 0) throw new LibraryError("This reel is being read right now, or was already sorted.");
}
