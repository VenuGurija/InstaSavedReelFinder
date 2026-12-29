import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { checkFolderName, cleanFolderName, resolveFolder } from "../src/lib/folders";
import { fetchReel } from "../src/lib/instagram";
import { parseDescription, pickStreams, wholeFileUrl } from "../src/lib/instagram/browser";
import { parseReelUrl, splitLinks } from "../src/lib/instagram/url";
import { extractMedia } from "../src/lib/media";
import { run } from "../src/lib/run";

describe("parseReelUrl", () => {
  it.each([
    "https://www.instagram.com/reel/ABC_123-x/?igsh=tracking",
    "https://instagram.com/reels/ABC_123-x",
    "instagram.com/p/ABC_123-x/",
    " https://www.instagram.com/some.user/reel/ABC_123-x/ ",
  ])("normalises %s", (link) => {
    expect(parseReelUrl(link)).toEqual({
      shortcode: "ABC_123-x",
      url: "https://www.instagram.com/reel/ABC_123-x/",
    });
  });
  it.each([
    "",
    "hello",
    "https://www.instagram.com/someuser/",
    "https://evil.com/reel/ABC123",
    "https://instagram.com.evil.com/reel/ABC123",
    "https://www.instagram.com@evil.com/reel/ABC123",
    "file:///reel/ABC123",
  ])("rejects %s", (link) => expect(parseReelUrl(link)).toBeNull());
});

it("splits pasted links and drops repeats", () => {
  expect(splitLinks(" a\nb, c\r\n\n a ")).toEqual(["a", "b", "c"]);
  expect(splitLinks("  \n")).toEqual([]);
});

describe("folders", () => {
  it.each([["  Claude   Animation ", { name: "Claude Animation" }], ["R&D", { name: "R&D" }]])("accepts %j", (input, expected) =>
    expect(checkFolderName(input)).toEqual(expected));
  it.each(["", " -- ", "one two three four", "x".repeat(41)])("rejects %j", (input) =>
    expect(checkFolderName(input)).toHaveProperty("problem"));
  it.each([
    ["Animation With Claude Code Tips", "Animation With Claude"],
    ["Tips for the kitchen", "Tips"],
    ["  Cooking ", "Cooking"],
    ["", "Other"],
  ])("cleans %j", (input, expected) => expect(cleanFolderName(input)).toBe(expected));
  it("reuses an equivalent folder", () => {
    expect(resolveFolder("food & travel", ["Cooking", "Food and Travel"])).toBe("Food and Travel");
    expect(resolveFolder("Fitness", ["Cooking"])).toBe("Fitness");
  });
});

describe("fetchReel", () => {
  const ref = { shortcode: "ABC123", url: "https://www.instagram.com/reel/ABC123/" };
  const reel = { videoPath: "v.mp4", caption: "", author: "", source: "x" };
  it("stops at the first method that works", async () => {
    const second = vi.fn();
    await expect(fetchReel(ref, "", [["a", async () => reel], ["b", second]])).resolves.toBe(reel);
    expect(second).not.toHaveBeenCalled();
  });
  it("falls back, and reports every reason if all fail", async () => {
    const fail = (m: string) => async () => Promise.reject(new Error(m));
    await expect(fetchReel(ref, "", [["a", fail("no")], ["b", async () => reel]])).resolves.toBe(reel);
    await expect(fetchReel(ref, "", [["a", fail("one")], ["b", fail("two")]])).rejects.toThrow(/a: one \| b: two/);
  });
});

describe("browser helpers", () => {
  it("removes byte ranges", () => {
    expect(wholeFileUrl("https://x.net/v.mp4?a=1&bytestart=0&byteend=99")).toBe("https://x.net/v.mp4?a=1");
  });
  it("picks one video and its audio, ignoring other qualities and other reels", () => {
    const url = (name: string, asset: number, tag: string) => {
      const efg = Buffer.from(JSON.stringify({ xpv_asset_id: asset, vencode_tag: tag })).toString("base64");
      return `https://x.net/${name}?efg=${encodeURIComponent(efg)}`;
    };
    const hd = url("hd", 1, "dash_baseline_1_v1");
    const sound = url("sound", 1, "dash_baseline_audio_v1");
    const other = [url("other", 2, "dash_baseline_1_v1"), url("other-a", 2, "dash_baseline_audio_v1")];
    expect(pickStreams([hd, url("sd", 1, "dash_baseline_2_v1"), ...other, sound])).toEqual([hd, sound]);
    expect(pickStreams(["https://x.net/plain.mp4"])).toEqual(["https://x.net/plain.mp4"]);
    expect(pickStreams([])).toEqual([]);
  });
  it("reads author and caption", () => {
    expect(parseDescription('1,204 likes, 8 comments - chef.anna on May 1, 2026: "Easy pasta: 3 steps"')).toEqual({
      author: "chef.anna",
      caption: "Easy pasta: 3 steps",
    });
    expect(parseDescription("something else")).toEqual({ author: "", caption: "something else" });
  });
});

describe("extractMedia", () => {
  let dir: string;
  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "reel-test-"));
  });
  afterAll(() => rm(dir, { recursive: true, force: true }));
  it.each([true, false])("extracts frames (sound: %s)", async (sound) => {
    const video = path.join(dir, "in.mp4");
    await run("ffmpeg", [
      "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=size=360x640:rate=15:duration=4",
      ...(sound ? ["-f", "lavfi", "-i", "sine=duration=4"] : []),
      "-pix_fmt", "yuv420p", video,
    ], 30_000);
    const media = await extractMedia(video, dir);
    expect(media.framePaths).toHaveLength(8);
    expect(media.audioPath !== null).toBe(sound);
  }, 30_000);
});
