export const RESTRICTED_MESSAGE =
  "This creator limits who can see this reel, so it can't be read automatically. Paste its caption, or a line about it.";

/** The creator hides the reel from visitors who are not signed in. Trying again cannot help. */
export class RestrictedError extends Error {
  constructor() {
    super(RESTRICTED_MESSAGE);
  }
}

/** Recognises Instagram's notice, e.g. "People under 25 can't see this content". */
export function isRestrictedNotice(pageText: string): boolean {
  return /people under \d+ can['’]t see this|set limits on who can see/i.test(pageText);
}
