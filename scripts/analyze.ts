// Usage: npm run analyze -- <link> [<link> ...]        full analysis (uses OpenAI)
//        npm run analyze -- --fetch-only <link> ...    only tests downloading (free)
import { config } from "dotenv";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { resolveReelUrl } from "../src/lib/instagram/url";

config({ path: ".env.local", quiet: true });
// Loaded after the settings above, because they read them on import.
const { processReel } = await import("../src/lib/process-reel");
const { fetchReel } = await import("../src/lib/instagram");
const { extractMedia, preparePhotos } = await import("../src/lib/media");

const args = process.argv.slice(2);
const fetchOnly = args.includes("--fetch-only");
const links = args.filter((a) => !a.startsWith("--"));
if (links.length === 0) {
  console.error("Usage: npm run analyze -- [--fetch-only] <instagram link> ...");
  process.exit(1);
}

const folders: string[] = [];
let failed = 0;
// One at a time, so Instagram is not hit with bursts and folders can be reused.
for (const link of links) {
  const started = Date.now();
  console.log(`\n=== ${link}`);
  try {
    const ref = await resolveReelUrl(link);
    if (!ref) throw new Error("Not an Instagram reel link");
    if (fetchOnly) {
      const dir = await mkdtemp(path.join(tmpdir(), "reel-"));
      try {
        const reel = await fetchReel(ref, dir);
        const media = reel.videoPath ? await extractMedia(reel.videoPath, dir) : await preparePhotos(reel.imagePaths, dir);
        console.log({
          source: reel.source,
          author: reel.author,
          caption: reel.caption.slice(0, 200),
          seconds: media.durationSeconds,
          frames: media.framePaths.length,
          audio: media.audioPath !== null,
        });
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    } else {
      const { thumbnail: _thumbnail, embedding: _embedding, ...result } = await processReel(ref, {
        folders: folders.map((name) => ({ name, description: "" })),
        corrections: [],
      });
      if (!folders.includes(result.folder)) folders.push(result.folder);
      console.dir(result, { depth: null, maxStringLength: 1500 });
    }
  } catch (error) {
    failed++;
    console.error(`FAILED: ${(error as Error).message}`);
  }
  console.log(`(${((Date.now() - started) / 1000).toFixed(1)}s)`);
}
console.log(`\n${links.length - failed} of ${links.length} succeeded.`);
process.exitCode = failed ? 1 : 0;
