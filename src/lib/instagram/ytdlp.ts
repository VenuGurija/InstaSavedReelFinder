import { existsSync } from "node:fs";
import path from "node:path";
import { run } from "../run";
import type { ReelFetcher } from "./types";

const YTDLP =
  process.env.YTDLP_PATH ??
  path.resolve(process.platform === "win32" ? ".venv/Scripts/yt-dlp.exe" : ".venv/bin/yt-dlp");

export const fetchWithYtDlp: ReelFetcher = async (ref, workDir) => {
  const videoPath = path.join(workDir, "ytdlp.mp4");
  const stdout = await run(
    YTDLP,
    [
      "--ignore-config",
      "--no-playlist",
      "--no-warnings",
      "--no-progress",
      "--socket-timeout", "20",
      "--retries", "2",
      "--max-filesize", "300M",
      "--format", "bv*[height<=1280]+ba/b",
      "--merge-output-format", "mp4",
      "--dump-json",
      "--no-simulate",
      "--output", videoPath,
      "--",
      ref.url,
    ],
    120_000,
  );
  if (!existsSync(videoPath)) throw new Error("yt-dlp finished but saved no video");
  const info = JSON.parse(stdout.trim().split(/\r?\n/)[0] ?? "{}");
  return {
    videoPath,
    imagePaths: [],
    caption: info.description ?? "",
    author: info.channel ?? info.uploader ?? "",
    source: "yt-dlp",
  };
};
