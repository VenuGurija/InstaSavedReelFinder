"use server";

import { spawn } from "node:child_process";
import { openSync, closeSync } from "node:fs";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "../db";
import { reels } from "../db/schema";
import { parseReelUrl } from "../lib/instagram/url";
import { addReel } from "../lib/queue";

export interface FormResult {
  ok: boolean;
  message: string;
}

export async function saveLink(_previous: FormResult | null, form: FormData): Promise<FormResult> {
  const ref = parseReelUrl(String(form.get("link") ?? ""));
  if (!ref) {
    return { ok: false, message: "That isn't a reel link. It should look like instagram.com/reel/ABC123." };
  }
  const added = await addReel(db(), ref);
  revalidatePath("/");
  return added
    ? { ok: true, message: "Saved. It will be sorted into a folder once it has been read." }
    : { ok: true, message: "You already saved this reel." };
}

/** Starts the worker on this PC instead of waiting for the next scheduled run. */
export async function readNow(): Promise<FormResult> {
  if (process.env.VERCEL) return { ok: false, message: "Reels are read on your PC, not on the hosted site." };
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
  await db()
    .update(reels)
    .set({ status: "pending", attempts: 0, error: null })
    .where(and(eq(reels.id, Number(form.get("id"))), eq(reels.status, "needs_help")));
  revalidatePath("/");
}
