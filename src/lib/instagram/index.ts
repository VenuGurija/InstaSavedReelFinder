import { fetchWithBrowser } from "./browser";
import { RestrictedError } from "./restricted";
import type { FetchedReel, ReelFetcher } from "./types";
import type { ReelRef } from "./url";
import { fetchWithYtDlp } from "./ytdlp";

const DEFAULT_FETCHERS: [string, ReelFetcher][] = [
  ["yt-dlp", fetchWithYtDlp],
  ["browser", fetchWithBrowser],
];

/** Tries each method in order. Throws with every reason if all of them fail. */
export async function fetchReel(
  ref: ReelRef,
  workDir: string,
  fetchers: [string, ReelFetcher][] = DEFAULT_FETCHERS,
): Promise<FetchedReel> {
  const reasons: string[] = [];
  for (const [name, fetcher] of fetchers) {
    try {
      return await fetcher(ref, workDir);
    } catch (error) {
      if (error instanceof RestrictedError) throw error;
      reasons.push(`${name}: ${(error as Error).message}`);
    }
  }
  throw new Error(`Could not fetch the reel. ${reasons.join(" | ")}`);
}
