// Uses scratch databases inside the local Docker Postgres.
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../src/db";
import { folders, rateLimits, reels } from "../src/db/schema";
import { keepRealSources } from "../src/lib/ai/fact-check";
import { afterSignIn, createSession, isValidSession, sameSecret, SESSION_DAYS } from "../src/lib/auth";
import { copyLibrary } from "../src/lib/copy-library";
import { allow } from "../src/lib/rate-limit";
import { scratchDatabase } from "./scratch-db";

let from: Db, to: Db;
beforeAll(async () => {
  [from, to] = await Promise.all([scratchDatabase("reels_test_from"), scratchDatabase("reels_test_to")]);
}, 60_000);
afterAll(() => Promise.all([from?.$client.end(), to?.$client.end()]));

describe("sessions", () => {
  const token = createSession("key", 1_000);
  it("accepts a genuine session until it expires", () => {
    expect(isValidSession("key", token, 2_000)).toBe(true);
    expect(isValidSession("key", token, 1_000 + SESSION_DAYS * 86_400_000)).toBe(false);
  });
  it("rejects anything else", () => {
    const [expires, signature] = token.split(".");
    for (const bad of [undefined, "", ".", expires, `${expires}.`, `${Number(expires) + 1}.${signature}`, `${token}.x`, `9e99.${signature}`])
      expect(isValidSession("key", bad, 2_000)).toBe(false);
    expect(isValidSession("another passcode", token, 2_000)).toBe(false);
  });
  it("compares secrets of any length", () => {
    expect(sameSecret("abc", "abc")).toBe(true);
    expect(sameSecret("abc", "abcd")).toBe(false);
  });
});

it("only returns to the share page after signing in", () => {
  expect(afterSignIn("/share?text=x")).toBe("/share?text=x");
  for (const bad of ["https://evil.com", "//evil.com/share?", "/share", undefined, ["/share?"]]) expect(afterSignIn(bad)).toBe("/");
});

describe("keepRealSources", () => {
  const claim = (verdict: "false" | "supported", ...sourceUrls: string[]) => ({ claim: "c", verdict, explanation: "e", sourceUrls });
  it("drops links the search never returned, and the verdict that relied on them", () => {
    const { claims } = keepRealSources(
      { claims: [claim("supported", "https://www.a.com/x/?utm_source=openai", "https://made-up.com"), claim("false", "https://made-up.com", "javascript:alert(1)")] },
      ["https://www.a.com/x", "javascript:alert(1)"],
      "now",
    );
    expect(claims[0]).toMatchObject({ verdict: "supported", sources: [{ url: "https://www.a.com/x", site: "a.com" }] });
    expect(claims[1]).toMatchObject({ verdict: "unclear", sources: [] });
  });
});

describe("allow", () => {
  it("holds even when requests arrive together, separately per key, until the time is up", async () => {
    const results = await Promise.all(Array.from({ length: 12 }, () => allow(to, "a", 5, 15)));
    expect(results.filter(Boolean)).toHaveLength(5);
    expect(await allow(to, "b", 5, 15)).toBe(true);
    await to.update(rateLimits).set({ resetAt: sql`now()` });
    expect(await allow(to, "a", 5, 15)).toBe(true);
  });
});

describe("copyLibrary", () => {
  it("copies reels with folders, once, without touching what is already there", async () => {
    const image = Buffer.from([9, 8, 7]);
    await from.insert(folders).values([{ name: "Unused" }, { name: "cooking" }]);
    await from.insert(reels).values([
      { shortcode: "a", url: "a", status: "ready", folderId: 2, title: "Pasta", tags: ["x"], thumbnail: image, embedding: Array(1536).fill(0.5), folderLocked: true },
      { shortcode: "b", url: "b", status: "processing" },
      { shortcode: "c", url: "c", status: "ready", title: "old copy" },
    ]);
    await to.insert(folders).values([{ name: "Cooking" }]);
    await to.insert(reels).values([{ shortcode: "c", url: "c", status: "ready", title: "online copy" }]);

    expect(await copyLibrary(from, to)).toEqual({ copied: 2, skipped: 1 });
    expect(await copyLibrary(from, to)).toEqual({ copied: 0, skipped: 3 });
    expect((await to.select().from(folders)).map((f) => f.name)).toEqual(["Cooking"]);
    const rows = await to.select().from(reels).orderBy(reels.shortcode);
    expect(rows[0]).toMatchObject({ title: "Pasta", folderId: 1, folderLocked: true, tags: ["x"], thumbnail: image });
    expect(rows[0]!.embedding).toHaveLength(1536);
    expect(rows[1]!.status).toBe("pending");
    expect(rows[2]!.title).toBe("online copy");
  });
});
