export interface ReelRef {
  /** Instagram's own ID for the reel; used to detect duplicates. */
  shortcode: string;
  /** Link without tracking parameters. */
  url: string;
}

const HOSTS = new Set(["instagram.com", "www.instagram.com", "m.instagram.com"]);
// Matches /reel/ID, /reels/ID, /p/ID, /tv/ID, each optionally after /username.
const PATH = /^\/(?:[\w.]+\/)?(?:reel|reels|p|tv)\/([\w-]{5,64})\/?$/;

/** Splits pasted text into links. Accepts one per line, or separated by spaces or commas. */
export function splitLinks(text: string): string[] {
  return [...new Set(text.split(/[\s,]+/).filter(Boolean))];
}

/** Returns null unless the input is a link to a single Instagram reel or post. */
export function parseReelUrl(input: string): ReelRef | null {
  const text = input.trim();
  let parsed: URL;
  try {
    parsed = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (!HOSTS.has(parsed.hostname)) return null;
  // instagram.com/share/... holds a temporary ID, not the reel's own: see resolveReelUrl.
  if (parsed.pathname.startsWith("/share/")) return null;
  const shortcode = PATH.exec(parsed.pathname)?.[1];
  if (!shortcode) return null;
  return { shortcode, url: `https://www.instagram.com/reel/${shortcode}/` };
}

/** Like parseReelUrl, but also follows the short instagram.com/share/... links some phones produce. */
export async function resolveReelUrl(input: string, request: typeof fetch = fetch): Promise<ReelRef | null> {
  const direct = parseReelUrl(input);
  if (direct) return direct;
  let next: URL;
  try {
    next = new URL(input.trim());
  } catch {
    return null;
  }
  for (let hop = 0; hop < 3; hop++) {
    // Checked on every hop, so a link can never make the server call another site.
    if (next.protocol !== "https:" || !HOSTS.has(next.hostname) || !next.pathname.startsWith("/share/")) return null;
    const response = await request(next, { redirect: "manual", signal: AbortSignal.timeout(8_000) }).catch(() => null);
    const location = response?.headers.get("location");
    if (!location) return null;
    next = new URL(location, next);
    const found = parseReelUrl(next.href);
    if (found) return found;
  }
  return null;
}
