const MAX_WORDS = 3;

/** Tidies a folder name and enforces the 3-word limit. */
export function cleanFolderName(name: string): string {
  const words = name.replace(/["'`#/\\]/g, " ").trim().split(/\s+/).filter(Boolean).slice(0, MAX_WORDS);
  // Cutting can leave a dangling connector, e.g. "Tips for the kitchen" -> "Tips for the".
  while (words.length > 1 && /^(and|or|for|with|of|the|to|in|&|-)$/i.test(words.at(-1)!)) words.pop();
  return words.join(" ") || "Other";
}

/** Uses an existing folder when only case, spacing or punctuation differs. */
export function resolveFolder(suggested: string, existing: string[]): string {
  const key = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^\p{L}\p{N}]/gu, "");
  const cleaned = cleanFolderName(suggested);
  return existing.find((name) => key(name) === key(cleaned)) ?? cleaned;
}
