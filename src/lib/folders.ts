const MAX_WORDS = 3;
const MAX_LENGTH = 40;
export const MAX_DESCRIPTION = 600;

/** Tidies a folder name and enforces the 3-word limit. */
export function cleanFolderName(name: string): string {
  const words = name.replace(/["'`#/\\]/g, " ").trim().split(/\s+/).filter(Boolean).slice(0, MAX_WORDS);
  // Cutting can leave a dangling connector, e.g. "Tips for the kitchen" -> "Tips for the".
  while (words.length > 1 && /^(and|or|for|with|of|the|to|in|&|-)$/i.test(words.at(-1)!)) words.pop();
  return words.join(" ") || "Other";
}

/** Checks a name typed by the owner. Unlike AI suggestions, it is never silently shortened. */
export function checkFolderName(input: string): { name: string } | { problem: string } {
  const name = input.trim().replace(/\s+/g, " ");
  if (!/[\p{L}\p{N}]/u.test(name)) return { problem: "Enter a folder name." };
  if (name.split(" ").length > MAX_WORDS) return { problem: `Use at most ${MAX_WORDS} words.` };
  if (name.length > MAX_LENGTH) return { problem: `Use at most ${MAX_LENGTH} characters.` };
  return { name };
}

/** Two names with the same key count as the same folder. */
export const folderKey = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^\p{L}\p{N}]/gu, "");

/** True when two names differ only in case, spacing or punctuation. */
export const sameFolder = (a: string, b: string): boolean => folderKey(a) === folderKey(b);

/** Uses an existing folder when only case, spacing or punctuation differs. */
export function resolveFolder(suggested: string, existing: string[]): string {
  const cleaned = cleanFolderName(suggested);
  return existing.find((name) => sameFolder(name, cleaned)) ?? cleaned;
}
