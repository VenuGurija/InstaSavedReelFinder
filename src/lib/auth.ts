import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "reel_session";
export const SESSION_DAYS = 90;
export const MIN_PASSCODE_LENGTH = 8;

/** Where to go after signing in. Only the share page is allowed, so a link cannot send the owner elsewhere. */
export function afterSignIn(next: unknown): string {
  return typeof next === "string" && next.startsWith("/share?") ? next : "/";
}

const digest = (text: string) => createHash("sha256").update(text).digest();

/** Compares without revealing, through timing, how much of the guess was right. */
export const sameSecret = (a: string, b: string): boolean => timingSafeEqual(digest(a), digest(b));

/** A signed expiry date. Changing the passcode changes the key, which signs every device out. */
export function createSession(key: string, now = Date.now()): string {
  const expires = String(now + SESSION_DAYS * 86_400_000);
  return `${expires}.${sign(key, expires)}`;
}

export function isValidSession(key: string, token: string | undefined, now = Date.now()): boolean {
  const [expires, signature, extra] = (token ?? "").split(".");
  if (!expires || !signature || extra !== undefined) return false;
  return sameSecret(signature, sign(key, expires)) && Number(expires) > now;
}

const sign = (key: string, text: string) => createHmac("sha256", key).update(`session:${text}`).digest("base64url");
