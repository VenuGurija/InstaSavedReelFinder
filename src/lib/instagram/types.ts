import type { ReelRef } from "./url";

export interface FetchedReel {
  videoPath: string;
  caption: string;
  author: string;
  source: string;
}

/** Downloads one reel into workDir, or throws with the reason it could not. */
export type ReelFetcher = (ref: ReelRef, workDir: string) => Promise<FetchedReel>;
