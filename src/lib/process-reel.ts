import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { analyzeReel } from "./ai/analyze";
import { embed } from "./ai/embed";
import { transcribe } from "./ai/transcribe";
import { fetchReel } from "./instagram";
import type { ReelRef } from "./instagram/url";
import { extractMedia } from "./media";

/** Fetches and understands one reel. The downloaded video is always deleted afterwards. */
export async function processReel(ref: ReelRef, existingFolders: string[]) {
  const workDir = await mkdtemp(path.join(tmpdir(), "reel-"));
  try {
    const reel = await fetchReel(ref, workDir);
    const media = await extractMedia(reel.videoPath, workDir);
    const transcript = media.audioPath ? await transcribe(media.audioPath) : "";
    const { analysis, usage } = await analyzeReel({
      caption: reel.caption,
      author: reel.author,
      transcript: transcript ?? "(speech not available)",
      framePaths: media.framePaths,
      existingFolders,
    });
    const embedding = await embed(
      [
        analysis.title,
        analysis.summary,
        `Folder: ${analysis.folder}`,
        `Tags: ${analysis.tags.join(", ")}`,
        `Mentions: ${analysis.mentions.join(", ")}`,
        reel.caption.slice(0, 3_000),
        (transcript ?? "").slice(0, 6_000),
      ].join("\n"),
    );
    return {
      ...analysis,
      ...ref,
      author: reel.author,
      caption: reel.caption,
      transcript,
      durationSeconds: media.durationSeconds,
      thumbnail: await readFile(media.thumbnailPath),
      embedding,
      source: reel.source,
      usage,
    };
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

export type ProcessedReel = Awaited<ReturnType<typeof processReel>>;
