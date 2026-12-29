"use server";

import { spawn } from "node:child_process";
import { openSync, closeSync } from "node:fs";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isLocal, ownerDb, requireOwner } from "./owner";
import { folders, reels } from "../db/schema";
import { parseReelUrl, splitLinks } from "../lib/instagram/url";
import { deleteReel, LibraryError, mergeFolder, moveReel, renameFolder, supplyManually } from "../lib/library";
import { MAX_LINKS, maxVideoMb } from "../lib/limits";
import { addReel } from "../lib/queue";

export interface FormResult {
  ok: boolean;
  message: string;
}

export async function saveLinks(_previous: FormResult | null, form: FormData): Promise<FormResult> {
  const database = await ownerDb();
  const links = splitLinks(String(form.get("links") ?? ""));
  if (links.length > MAX_LINKS) return { ok: false, message: `Add at most ${MAX_LINKS} links at a time.` };
  let added = 0;
  let known = 0;
  const bad: string[] = [];
  for (const link of links) {
    const ref = parseReelUrl(link);
    if (!ref) bad.push(link.length > 60 ? `${link.slice(0, 60)}...` : link);
    else if (await addReel(database, ref)) added++;
    else known++;
  }
  revalidatePath("/");
  if (added + known === 0) {
    return { ok: false, message: "No reel link found. Links look like instagram.com/reel/ABC123." };
  }
  const parts = [
    added && `${added} ${added === 1 ? "reel" : "reels"} saved, sorted once read.`,
    known && `${known} already saved.`,
    bad.length && `Not reel links: ${bad.slice(0, 3).join(", ")}${bad.length > 3 ? ` and ${bad.length - 3} more` : ""}.`,
  ];
  return { ok: bad.length === 0, message: parts.filter(Boolean).join(" ") };
}

/** Runs a change and turns fixable problems into a message instead of an error page. */
async function attempt(change: () => Promise<string>): Promise<FormResult> {
  try {
    const message = await change();
    revalidatePath("/", "layout");
    return { ok: true, message };
  } catch (error) {
    if (error instanceof LibraryError) return { ok: false, message: error.message };
    throw error;
  }
}

const idFrom = (form: FormData, field: string): number => {
  const id = Number(form.get(field));
  if (!Number.isInteger(id) || id < 1 || id > 2_147_483_647) throw new LibraryError("Choose a folder.");
  return id;
};

export async function renameFolderAction(_previous: FormResult | null, form: FormData): Promise<FormResult> {
  return attempt(async () => {
    await renameFolder(await ownerDb(), idFrom(form, "id"), String(form.get("name") ?? ""));
    return "Renamed.";
  });
}

export async function mergeFolderAction(_previous: FormResult | null, form: FormData): Promise<FormResult> {
  const result = await attempt(async () => {
    await mergeFolder(await ownerDb(), idFrom(form, "id"), idFrom(form, "into"));
    return "Merged.";
  });
  if (result.ok) redirect(`/folder/${Number(form.get("into"))}`);
  return result;
}

export async function moveReelAction(_previous: FormResult | null, form: FormData): Promise<FormResult> {
  let folderId = 0;
  const result = await attempt(async () => {
    const target = form.get("folder") === "new" ? String(form.get("newName") ?? "") : idFrom(form, "folder");
    folderId = await moveReel(await ownerDb(), idFrom(form, "id"), target);
    return "Moved.";
  });
  // Moving the last reel removes the folder being viewed, so follow the reel instead of showing "not found".
  if (result.ok && (await isGone(form.get("viewing")))) redirect(`/folder/${folderId}`);
  return result;
}

export async function deleteReelAction(_previous: FormResult | null, form: FormData): Promise<FormResult> {
  const result = await attempt(async () => {
    await deleteReel(await ownerDb(), idFrom(form, "id"));
    return "Deleted.";
  });
  if (result.ok && (await isGone(form.get("viewing")))) redirect("/");
  return result;
}

async function isGone(viewing: FormDataEntryValue | null): Promise<boolean> {
  const id = Number(viewing);
  if (!id) return false;
  const database = await ownerDb();
  return (await database.select({ id: folders.id }).from(folders).where(eq(folders.id, id))).length === 0;
}

export async function supplyManuallyAction(_previous: FormResult | null, form: FormData): Promise<FormResult> {
  const text = String(form.get("text") ?? "").trim().slice(0, 10_000);
  const file = form.get("video");
  const video = file instanceof File && file.size > 0 ? file : null;
  if (!text && !video) return { ok: false, message: "Paste the caption or choose the video file." };
  const maxMb = maxVideoMb(isLocal());
  if (video && video.size > maxMb * 1024 * 1024) {
    return { ok: false, message: `The video is over ${maxMb} MB.` };
  }
  return attempt(async () => {
    await supplyManually(await ownerDb(), idFrom(form, "id"), text, video && Buffer.from(await video.arrayBuffer()));
    return "Saved. It will be read from this.";
  });
}

/** Starts the worker on this PC instead of waiting for the next scheduled run. */
export async function readNow(): Promise<FormResult> {
  await requireOwner();
  if (!isLocal()) return { ok: false, message: "Reels are read on your PC, not on this site." };
  if (!process.env.OPENAI_API_KEY) {
    return { ok: false, message: "Add your OpenAI key to .env.local, save the file, then try again." };
  }
  const log = openSync("worker.log", "a");
  try {
    const worker = spawn(process.execPath, ["--import", "tsx", "worker/index.ts"], {
      detached: true,
      windowsHide: true,
      stdio: ["ignore", log, log],
    });
    worker.on("error", (error) => console.error("Worker failed to start:", error));
    worker.unref();
  } finally {
    closeSync(log);
  }
  return { ok: true, message: "Reading your reels. This page updates by itself." };
}

export async function retryReel(form: FormData): Promise<void> {
  const database = await ownerDb();
  await database
    .update(reels)
    .set({ status: "pending", attempts: 0, error: null })
    .where(and(eq(reels.id, Number(form.get("id"))), eq(reels.status, "needs_help")));
  revalidatePath("/");
}
