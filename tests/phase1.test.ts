import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { checkFolderName, cleanFolderName, resolveFolder } from "../src/lib/folders";
import { fetchReel } from "../src/lib/instagram";
import { findPost, parseDescription, pickStreams, wholeFileUrl } from "../src/lib/instagram/browser";
import { isRestrictedNotice, RestrictedError } from "../src/lib/instagram/restricted";
import { parseReelUrl, resolveReelUrl, splitLinks } from "../src/lib/instagram/url";
import { extractMedia, preparePhotos } from "../src/lib/media";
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
    "https://www.instagram.com/share/reel/BAtemporary/",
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
  const reel = { videoPath: "v.mp4", imagePaths: [], caption: "", author: "", source: "x" };
  it("stops at the first method that works", async () => {
    const second = vi.fn();
    await expect(fetchReel(ref, "", [["a", async () => reel], ["b", second]])).resolves.toBe(reel);
    expect(second).not.toHaveBeenCalled();
  });
  it("gives the plain reason when the creator limits the reel", async () => {
    const limited = async () => Promise.reject(new RestrictedError());
    await expect(fetchReel(ref, "", [["a", async () => Promise.reject(new Error("x"))], ["b", limited]])).rejects.toThrow(/^This creator limits/);
    expect(isRestrictedNotice("Log In People under 25 can't see this content")).toBe(true);
    expect(isRestrictedNotice("Log In Sign Up Sorry, this page isn't available.")).toBe(false);
  });
  it("falls back, and reports every reason if all fail", async () => {
    const fail = (m: string) => async () => Promise.reject(new Error(m));
    await expect(fetchReel(ref, "", [["a", fail("no")], ["b", async () => reel]])).resolves.toBe(reel);
    await expect(fetchReel(ref, "", [["a", fail("one")], ["b", fail("two")]])).rejects.toThrow(/a: one \| b: two/);
  });
});

describe("resolveReelUrl", () => {
  const reply = (location?: string) =>
    vi.fn(async () => new Response(null, { status: location ? 302 : 200, headers: location ? { location } : {} }));
  it("follows a share link to the real reel", async () => {
    const request = reply("https://www.instagram.com/reel/REAL123/?igsh=x");
    expect((await resolveReelUrl("https://www.instagram.com/share/reel/BAtemp/", request))?.shortcode).toBe("REAL123");
  });
  it("never requests anything but an Instagram share link", async () => {
    const request = reply("https://evil.com/share/x");
    for (const link of ["https://evil.com/share/x", "http://www.instagram.com/share/x", "https://www.instagram.com/someone/", "nonsense"])
      expect(await resolveReelUrl(link, request)).toBeNull();
    expect(request).not.toHaveBeenCalled();
    expect(await resolveReelUrl("https://www.instagram.com/share/x", request)).toBeNull();
    expect(request).toHaveBeenCalledTimes(1);
  });
});

describe("findPost", () => {
  const photo = (name: string) => ({ image_versions2: { candidates: [{ url: `${name}-s`, width: 320 }, { url: name, width: 1440 }] } });
  const page = (post: object) => ["not json MINE", JSON.stringify({ a: [{ code: "OTHER", ...photo("wrong") }, { deep: { post } }] })];
  it("reads every slide of the right post at full size", () => {
    const post = { code: "MINE", caption: { text: "Hi" }, user: { username: "me" }, carousel_media: [photo("1"), photo("2")] };
    expect(findPost(page(post), "MINE")).toEqual({ caption: "Hi", author: "me", hasVideo: false, imageUrls: ["1", "2"] });
  });
  it("recognises a video, and copes with a missing post", () => {
    expect(findPost(page({ code: "MINE", ...photo("1"), video_versions: [{}] }), "MINE")?.hasVideo).toBe(true);
    expect(findPost(page({ code: "MINE" }), "MINE")).toBeNull();
    expect(findPost([], "MINE")).toBeNull();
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

it("prepares photos of any size", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "reel-test-"));
  try {
    const files = ["photo00", "photo01"].map((n) => path.join(dir, n));
    for (const [i, size] of ["1441x1801", "301x200"].entries())
      await run("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", `testsrc=size=${size}`, "-frames:v", "1", "-f", "mjpeg", files[i]!], 20_000);
    const media = await preparePhotos(files, dir);
    expect(media).toMatchObject({ durationSeconds: null, audioPath: null });
    expect(media.framePaths).toHaveLength(2);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}, 30_000);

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
