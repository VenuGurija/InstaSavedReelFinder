import { and, asc, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import type { Db } from "../db";
import { folderAliases, folders, reels, type Reel } from "../db/schema";
import type { FilingContext } from "./ai/analyze";
import { folderKey, resolveFolder } from "./folders";
import { RestrictedError } from "./instagram/restricted";
import type { ReelRef } from "./instagram/url";
import { lockFolders, type Tx } from "./library";
import type { ManualInput, ProcessedReel } from "./process-reel";

export const MAX_ATTEMPTS = 3;
const CLAIM_EXPIRES = sql`now() - interval '15 minutes'`;

/** Saves a link as pending. Returns false if this reel was already saved. */
export async function addReel(db: Db, ref: ReelRef): Promise<boolean> {
  const added = await db.insert(reels).values(ref).onConflictDoNothing().returning({ id: reels.id });
  return added.length > 0;
}

/** Atomically takes the oldest waiting reel, so two workers never process the same one. */
export async function claimNext(db: Db, skip: number[] = []): Promise<Reel | undefined> {
  const next = db
    .select({ id: reels.id })
    .from(reels)
    .where(
      and(
        lt(reels.attempts, MAX_ATTEMPTS),
        // "processing" with an expired claim means an earlier worker crashed.
        sql`(${reels.status} = 'pending' or (${reels.status} = 'processing' and ${reels.claimedAt} < ${CLAIM_EXPIRES}))`,
        skip.length ? sql`${reels.id} not in ${skip}` : undefined,
      ),
    )
    .orderBy(asc(reels.createdAt), asc(reels.id))
    .limit(1)
    .for("update", { skipLocked: true });
  const [claimed] = await db
    .update(reels)
    .set({ status: "processing", claimedAt: sql`now()`, attempts: sql`${reels.attempts} + 1` })
    .where(inArray(reels.id, next))
    .returning();
  return claimed;
}

/** The owner's folders, and the reels they filed by hand, which show how they like things sorted. */
async function filingContext(db: Db): Promise<FilingContext> {
  const [folderList, moved] = await Promise.all([
    db.select({ name: folders.name, description: folders.description }).from(folders).orderBy(asc(folders.id)),
    db
      .select({ title: reels.title, tags: reels.tags, suggested: reels.aiFolder, chosen: folders.name })
      .from(reels)
      .innerJoin(folders, eq(folders.id, reels.folderId))
      .where(and(eq(reels.folderLocked, true), eq(reels.status, "ready")))
      .orderBy(desc(reels.processedAt))
      .limit(40),
  ]);
  return {
    folders: folderList,
    corrections: moved
      .filter((m) => m.suggested !== m.chosen)
      .map((m) => ({ reel: `${m.title} (${m.tags.slice(0, 5).join(", ")})`, suggested: m.suggested, chosen: m.chosen })),
  };
}

async function folderFor(tx: Tx, suggested: string): Promise<number> {
  const existing = (await tx.select({ name: folders.name }).from(folders)).map((f) => f.name);
  const name = resolveFolder(suggested, existing);
  if (!existing.includes(name)) {
    const [alias] = await tx.select().from(folderAliases).where(eq(folderAliases.key, folderKey(name)));
    if (alias) return alias.folderId;
  }
  await tx.insert(folders).values({ name }).onConflictDoNothing();
  const [folder] = await tx.select({ id: folders.id }).from(folders).where(eq(folders.name, name));
  return folder!.id;
}

async function saveResult(db: Db, id: number, result: ProcessedReel): Promise<void> {
  await db.transaction(async (tx) => {
    await lockFolders(tx);
    const [current] = await tx
      .select({ locked: reels.folderLocked, folderId: reels.folderId })
      .from(reels)
      .where(eq(reels.id, id));
    if (!current) return; // Deleted by the owner while it was being read.
    let folderId = current.locked ? current.folderId : null;
    if (folderId === null) folderId = await folderFor(tx, result.folder);
    await tx
      .update(reels)
      .set({
        status: "ready",
        error: null,
        folderId,
        aiFolder: result.folder,
        manualText: null,
        manualVideo: null,
        title: result.title,
        summary: result.summary,
        tags: result.tags,
        mentions: result.mentions,
        onScreenText: result.onScreenText,
        author: result.author,
        caption: result.caption,
        transcript: result.transcript,
        durationSeconds: result.durationSeconds,
        thumbnail: result.thumbnail,
        embedding: result.embedding,
        processedAt: sql`now()`,
      })
      .where(eq(reels.id, id));
  });
}

/** A bad key or an exhausted quota affects every reel, so the run should stop rather than blame the reel. */
function isAccountProblem(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  return status === 401 || status === 403 || status === 429;
}

export type Processor = (ref: ReelRef, filing: FilingContext, manual?: ManualInput) => Promise<ProcessedReel>;

/** Processes everything pending once, then returns. A failed reel is retried on later runs, up to MAX_ATTEMPTS. */
export async function runQueue(db: Db, process: Processor, log: (line: string) => void = () => {}) {
  await db
    .update(reels)
    .set({ status: "needs_help", error: "Processing stopped unexpectedly several times." })
    .where(
      and(eq(reels.status, "processing"), gte(reels.attempts, MAX_ATTEMPTS), lt(reels.claimedAt, CLAIM_EXPIRES)),
    );

  const tried: number[] = [];
  let ready = 0;
  for (let reel = await claimNext(db); reel; reel = await claimNext(db, tried)) {
    tried.push(reel.id);
    log(`Reading ${reel.url}`);
    try {
      const manual =
        reel.manualText !== null || reel.manualVideo !== null
          ? { text: reel.manualText ?? "", video: reel.manualVideo }
          : undefined;
      const result = await process({ shortcode: reel.shortcode, url: reel.url }, await filingContext(db), manual);
      await saveResult(db, reel.id, result);
      ready++;
      log(`  Ready: "${result.title}" in ${result.folder}`);
    } catch (error) {
      const message = (error as Error).message.slice(0, 1_000);
      if (isAccountProblem(error)) {
        await db
          .update(reels)
          .set({ status: "pending", attempts: reel.attempts - 1, error: `OpenAI: ${message}` })
          .where(eq(reels.id, reel.id));
        throw new Error(`Stopped because of an OpenAI account problem: ${message}`);
      }
      const status = reel.attempts >= MAX_ATTEMPTS || error instanceof RestrictedError ? "needs_help" : "pending";
      await db.update(reels).set({ status, error: message }).where(eq(reels.id, reel.id));
      log(`  Failed (attempt ${reel.attempts} of ${MAX_ATTEMPTS}): ${message}`);
    }
  }
  return { ready, failed: tried.length - ready };
}
