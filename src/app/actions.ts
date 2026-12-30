"use server";

import { spawn } from "node:child_process";
import { openSync, closeSync } from "node:fs";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isLocal, ownerDb, requireOwner } from "./owner";
import { folders, reels } from "../db/schema";
import { resolveReelUrl, splitLinks } from "../lib/instagram/url";
import {
  createFolder, deleteEmptyFolder, deleteReel, LibraryError, mergeFolder, moveReel, supplyManually, updateFolder,
} from "../lib/library";
import { factCheck } from "../lib/ai/fact-check";
import { allow } from "../lib/rate-limit";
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
    const ref = await resolveReelUrl(link);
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

export async function createFolderAction(_previous: FormResult | null, form: FormData): Promise<FormResult> {
  let id = 0;
  const result = await attempt(async () => {
    id = await createFolder(await ownerDb(), String(form.get("name") ?? ""), String(form.get("description") ?? ""));
    return "Created.";
  });
  if (result.ok) redirect(`/folder/${id}`);
  return result;
}

export async function deleteFolderAction(_previous: FormResult | null, form: FormData): Promise<FormResult> {
  const result = await attempt(async () => {
    await deleteEmptyFolder(await ownerDb(), idFrom(form, "id"));
    return "Deleted.";
  });
  if (result.ok) redirect("/");
  return result;
}

export async function factCheckAction(_previous: FormResult | null, form: FormData): Promise<FormResult> {
  return attempt(async () => {
    const database = await ownerDb();
    const id = idFrom(form, "id");
    const [reel] = await database.select().from(reels).where(and(eq(reels.id, id), eq(reels.status, "ready")));
    if (!reel) throw new LibraryError("This reel no longer exists.");
    // Each check costs a few cents of OpenAI credit at most.
    if (!(await allow(database, "fact-check", 20, 60))) {
      throw new LibraryError("That's 20 checks this hour. Try again later.");
    }
    const result = await factCheck(reel).catch((error: Error) => {
      console.error("Fact check failed:", error.message);
      throw new LibraryError("The check didn't finish. Try again in a moment.");
    });
    await database.update(reels).set({ factCheck: result }).where(eq(reels.id, id));
    return "";
  });
}

export async function updateFolderAction(_previous: FormResult | null, form: FormData): Promise<FormResult> {
  return attempt(async () => {
    const name = String(form.get("name") ?? "");
    await updateFolder(await ownerDb(), idFrom(form, "id"), name, String(form.get("description") ?? ""));
    return "Saved.";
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
