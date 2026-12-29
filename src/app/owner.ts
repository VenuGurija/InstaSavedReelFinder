import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db, type Db } from "../db";
import { isValidSession, MIN_PASSCODE_LENGTH, SESSION_COOKIE } from "../lib/auth";

/** Set only by `npm run dev`, which is reachable from this PC alone. Anywhere else a passcode is required. */
export const isLocal = (): boolean => process.env.REEL_FINDER_LOCAL === "1";

/** The passcode, or null if it is missing or too short, in which case nobody can sign in. */
export function passcode(): string | null {
  const value = process.env.APP_PASSCODE ?? "";
  return value.length >= MIN_PASSCODE_LENGTH ? value : null;
}

/** Includes the database password, so a stolen cookie cannot be used to guess the passcode offline. */
export const sessionKey = (code: string): string => `${code}\n${process.env.DATABASE_URL ?? ""}`;

export async function isOwner(): Promise<boolean> {
  if (isLocal()) return true;
  const code = passcode();
  return code !== null && isValidSession(sessionKey(code), (await cookies()).get(SESSION_COOKIE)?.value);
}

export async function requireOwner(): Promise<void> {
  if (!(await isOwner())) redirect("/login");
}

/** The only way pages and actions get the database, so none of them can skip the passcode by mistake. */
export async function ownerDb(): Promise<Db> {
  await requireOwner();
  return db();
}
