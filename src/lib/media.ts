import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { run } from "./run";

const FRAME_COUNT = 8;

export interface ExtractedMedia {
  /** Null for photos. */
  durationSeconds: number | null;
  framePaths: string[];
  thumbnailPath: string;
  /** Null when the reel has no sound track. */
  audioPath: string | null;
}

export async function extractMedia(videoPath: string, workDir: string): Promise<ExtractedMedia> {
  const probe = JSON.parse(
    await run("ffprobe", ["-v", "error", "-show_format", "-show_streams", "-of", "json", videoPath], 20_000),
  );
  const durationSeconds = Number(probe.format?.duration);
  if (!(durationSeconds > 0)) throw new Error("The video has no readable duration");
  const hasAudio = probe.streams.some((s: { codec_type: string }) => s.codec_type === "audio");

  const audioPath = hasAudio ? path.join(workDir, "audio.mp3") : null;
  const thumbnailPath = path.join(workDir, "thumbnail.jpg");
  await Promise.all([
    run(
      "ffmpeg",
      [
        "-v", "error", "-y", "-ss", String(durationSeconds * 0.1), "-i", videoPath,
        "-frames:v", "1", "-vf", "scale=360:-2", "-q:v", "5", thumbnailPath,
      ],
      60_000,
    ),
    run(
      "ffmpeg",
      [
        "-v", "error", "-y", "-i", videoPath,
        "-vf", `fps=${FRAME_COUNT / durationSeconds},scale='min(768,iw)':-2`,
        "-frames:v", String(FRAME_COUNT), "-q:v", "4",
        path.join(workDir, "frame%02d.jpg"),
      ],
      120_000,
    ),
    // Mono 48 kbps keeps an hour of speech under OpenAI's 25 MB upload limit.
    audioPath &&
      run(
        "ffmpeg",
        ["-v", "error", "-y", "-i", videoPath, "-vn", "-ac", "1", "-ar", "16000", "-b:a", "48k", audioPath],
        120_000,
      ),
  ]);

  const framePaths = (await readdir(workDir))
    .filter((name) => /^frame\d+\.jpg$/.test(name))
    .sort()
    .map((name) => path.join(workDir, name));
  if (framePaths.length === 0) throw new Error("No frames could be read from the video");
  const audioUsable = audioPath !== null && (await stat(audioPath)).size > 1_000;
  return { durationSeconds, framePaths, thumbnailPath, audioPath: audioUsable ? audioPath : null };
}

/** Prepares the pictures of a photo post the same way as video frames. */
export async function preparePhotos(imagePaths: string[], workDir: string): Promise<ExtractedMedia> {
  const convert = (input: string, width: number, output: string) =>
    run("ffmpeg", ["-v", "error", "-y", "-i", input, "-frames:v", "1", "-vf", `scale='min(${width},iw)':-2`, "-q:v", "4", output], 30_000);
  const framePaths = imagePaths.map((_, i) => path.join(workDir, `frame${String(i + 1).padStart(2, "0")}.jpg`));
  const thumbnailPath = path.join(workDir, "thumbnail.jpg");
  // One at a time: a post can have 20 large pictures.
  for (const [i, input] of imagePaths.entries()) await convert(input, 768, framePaths[i]!);
  await convert(imagePaths[0]!, 360, thumbnailPath);
  return { durationSeconds: null, framePaths, thumbnailPath, audioPath: null };
}
