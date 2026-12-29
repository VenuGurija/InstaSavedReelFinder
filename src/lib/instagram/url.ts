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
  const shortcode = PATH.exec(parsed.pathname)?.[1];
  if (!shortcode) return null;
  return { shortcode, url: `https://www.instagram.com/reel/${shortcode}/` };
}
