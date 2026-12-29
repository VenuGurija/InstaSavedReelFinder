import { writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
import { run } from "../run";
import type { ReelFetcher } from "./types";

/** Instagram serves separate audio and video files in byte ranges; drop the range to get whole files. */
export function wholeFileUrl(raw: string): string {
  const url = new URL(raw);
  url.searchParams.delete("bytestart");
  url.searchParams.delete("byteend");
  return url.toString();
}

/** Instagram labels each media file, in its `efg` parameter, with the video it belongs to and its type. */
function mediaLabel(raw: string): { asset: string; isAudio: boolean } {
  try {
    const efg = new URL(raw).searchParams.get("efg") ?? "";
    const label = JSON.parse(Buffer.from(efg, "base64").toString("utf8"));
    return { asset: String(label.xpv_asset_id ?? ""), isAudio: /audio/.test(label.vencode_tag ?? "") };
  } catch {
    return { asset: "", isAudio: false };
  }
}

/**
 * The page loads several qualities of one video, a separate audio track, and sometimes other reels.
 * Picks one video and the audio of the first video loaded, which is the reel itself.
 */
export function pickStreams(urls: string[]): string[] {
  const labelled = urls.map((url) => ({ url, ...mediaLabel(url) }));
  const own = labelled.filter((m) => m.asset === labelled[0]?.asset);
  const video = own.find((m) => !m.isAudio);
  const audio = own.find((m) => m.isAudio);
  return [video, audio].flatMap((m) => (m ? [m.url] : []));
}

/** og:description looks like: `12 likes, 3 comments - user on May 1, 2026: "caption"`. */
export function parseDescription(description: string): { caption: string; author: string } {
  const match = /^.*? - ([\w.]+) (?:on )?[^:]*: ["“]([\s\S]*?)["”]?\.?\s*$/.exec(description);
  return match ? { author: match[1]!, caption: match[2]! } : { author: "", caption: description };
}

/** Opens the public page like a visitor, closes the login popup, and saves the video it plays. */
export const fetchWithBrowser: ReelFetcher = async (ref, workDir) => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ locale: "en-US" });
    const media = new Set<string>();
    page.on("response", (response) => {
      const type = response.headers()["content-type"] ?? "";
      if (type.startsWith("video/") || type.startsWith("audio/")) media.add(wholeFileUrl(response.url()));
    });
    await page.goto(ref.url, { waitUntil: "domcontentloaded", timeout: 45_000 });
    if (page.url().includes("/accounts/login")) throw new Error("Instagram requires login for this reel");

    await page
      .locator('div[role="dialog"] [aria-label="Close"]')
      .first()
      .click({ timeout: 6_000 })
      .catch(() => {}); // The popup does not always appear.
    await page.locator("video").first().waitFor({ state: "attached", timeout: 15_000 }).catch(() => {});
    await page.evaluate(() => document.querySelector("video")?.play().catch(() => {}));
    await page.waitForTimeout(4_000);
    if (media.size === 0) throw new Error("The page opened but no video loaded");

    const description =
      (await page
        .locator('meta[property="og:description"]')
        .first()
        .getAttribute("content", { timeout: 3_000 })
        .catch(() => "")) ?? "";

    const files: string[] = [];
    for (const url of pickStreams([...media])) {
      const response = await page.request.get(url, { headers: { referer: "https://www.instagram.com/" } });
      if (!response.ok()) continue;
      const file = path.join(workDir, `part${files.length}.mp4`);
      await writeFile(file, await response.body());
      files.push(file);
    }
    if (files.length === 0) throw new Error("The video files could not be downloaded");

    const videoPath = await joinStreams(files, path.join(workDir, "browser.mp4"));
    return { videoPath, ...parseDescription(description), source: "browser" };
  } finally {
    await browser.close();
  }
};

async function joinStreams(files: string[], output: string): Promise<string> {
  const kinds = await Promise.all(
    files.map((file) =>
      run("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type", "-of", "csv=p=0", file], 20_000),
    ),
  );
  const video = kinds.findIndex((k) => k.includes("video"));
  if (video < 0) throw new Error("No video stream found");
  if (kinds[video]!.includes("audio")) return files[video]!;
  const audio = kinds.findIndex((k) => k.includes("audio") && !k.includes("video"));
  if (audio < 0) return files[video]!;
  await run(
    "ffmpeg",
    ["-v", "error", "-y", "-i", files[video]!, "-i", files[audio]!, "-map", "0:v:0", "-map", "1:a:0", "-c", "copy", output],
    60_000,
  );
  return output;
}
