import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { analyzeReel, type FilingContext } from "./ai/analyze";
import { embed, reelText } from "./ai/embed";
import { transcribe } from "./ai/transcribe";
import { fetchReel } from "./instagram";
import type { ReelRef } from "./instagram/url";
import { extractMedia, preparePhotos } from "./media";

/** What the owner supplied for a reel Instagram would not serve. */
export interface ManualInput {
  text: string;
  video: Buffer | null;
}

/** Fetches and understands one reel. The downloaded video is always deleted afterwards. */
export async function processReel(ref: ReelRef, filing: FilingContext, manual?: ManualInput) {
  const workDir = await mkdtemp(path.join(tmpdir(), "reel-"));
  try {
    const reel = manual ? await saveManual(manual, workDir) : await fetchReel(ref, workDir);
    const media = reel.videoPath
      ? await extractMedia(reel.videoPath, workDir)
      : reel.imagePaths.length > 0
        ? await preparePhotos(reel.imagePaths, workDir)
        : null;
    // Null means the speech is unknown; an empty string means there was none.
    const transcript = media ? (media.audioPath ? await transcribe(media.audioPath) : "") : null;
    const { analysis, usage } = await analyzeReel({
      caption: reel.caption,
      author: reel.author,
      transcript: transcript ?? "(speech not available)",
      framePaths: media?.framePaths ?? [],
      filing,
    });
    const embedding = await embed(reelText({ ...analysis, caption: reel.caption, transcript }));
    return {
      ...analysis,
      ...ref,
      author: reel.author,
      caption: reel.caption,
      transcript,
      durationSeconds: media?.durationSeconds ?? null,
      thumbnail: media ? await readFile(media.thumbnailPath) : null,
      embedding,
      source: reel.source,
      usage,
    };
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

async function saveManual(manual: ManualInput, workDir: string) {
  const videoPath = manual.video ? path.join(workDir, "manual.mp4") : null;
  if (videoPath && manual.video) await writeFile(videoPath, manual.video);
  return { videoPath, imagePaths: [] as string[], caption: manual.text, author: "", source: "manual" };
}

export type ProcessedReel = Awaited<ReturnType<typeof processReel>>;
