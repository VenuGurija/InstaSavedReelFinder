import type { ReelRef } from "./url";

export interface FetchedReel {
  /** Null for a photo post. */
  videoPath: string | null;
  /** The photos of a photo post, in order. */
  imagePaths: string[];
  caption: string;
  author: string;
  source: string;
}

/** Downloads one reel into workDir, or throws with the reason it could not. */
export type ReelFetcher = (ref: ReelRef, workDir: string) => Promise<FetchedReel>;
