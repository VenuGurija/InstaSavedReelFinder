"use server";

import { createHash } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "../../db";
import { createSession, sameSecret, SESSION_COOKIE, SESSION_DAYS } from "../../lib/auth";
import { allow } from "../../lib/rate-limit";
import type { FormResult } from "../actions";
import { passcode, sessionKey } from "../owner";
import { afterSignIn } from "../../lib/auth";

export async function signIn(_previous: FormResult | null, form: FormData): Promise<FormResult> {
  const code = passcode();
  if (!code) return { ok: false, message: "No passcode has been set up yet." };

  // Vercel sets this header itself, so visitors cannot fake it. Hashed, to avoid storing addresses.
  const ip = (await headers()).get("x-real-ip") ?? "unknown";
  const visitor = createHash("sha256").update(`${sessionKey(code)}${ip}`).digest("hex").slice(0, 32);
  // Counted before checking, so sending many guesses at once does not get around the limit.
  const allowed = (await allow(db(), `login:${visitor}`, 10, 15)) && (await allow(db(), "login:everyone", 100, 15));
  if (!allowed) return { ok: false, message: "Too many tries. Wait 15 minutes, then try again." };

  if (!sameSecret(String(form.get("passcode") ?? ""), code)) return { ok: false, message: "That passcode isn't right." };
  (await cookies()).set(SESSION_COOKIE, createSession(sessionKey(code)), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
  redirect(afterSignIn(form.get("next")));
}

export async function signOut(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
