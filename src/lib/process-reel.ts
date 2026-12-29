import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { analyzeReel } from "./ai/analyze";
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
      transcript,
      framePaths: media.framePaths,
      existingFolders,
    });
    return {
      ...analysis,
      ...ref,
      author: reel.author,
      caption: reel.caption,
      transcript,
      durationSeconds: media.durationSeconds,
      source: reel.source,
      usage,
    };
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}
