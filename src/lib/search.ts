import { and, cosineDistance, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import type { Db } from "../db";
import { folders, reels } from "../db/schema";
import { embed } from "./ai/embed";
import { pickMatches, type Candidate } from "./ai/pick-matches";

export const MAX_QUERY_LENGTH = 200;
const CANDIDATES = 20;

// Title, folder and tags say most about a reel, so they weigh more than the caption or speech.
const document = sql`(
  setweight(to_tsvector('english', concat_ws(' ', ${reels.title}, ${folders.name}, array_to_string(${reels.tags}, ' '), array_to_string(${reels.mentions}, ' '), ${reels.author})), 'A') ||
  setweight(to_tsvector('english', concat_ws(' ', ${reels.summary}, ${reels.onScreenText})), 'B') ||
  setweight(to_tsvector('english', concat_ws(' ', ${reels.caption}, ${reels.transcript})), 'C'))`;

/** Reels containing any of the words, best first. */
async function byKeyword(db: Db, query: string): Promise<number[]> {
  // plainto_tsquery drops filler words and requires all the rest; "|" loosens that to any of them.
  const words = sql`replace(plainto_tsquery('english', ${query})::text, '&', '|')::tsquery`;
  const rows = await db
    .select({ id: reels.id })
    .from(reels)
    .leftJoin(folders, eq(folders.id, reels.folderId))
    .where(and(eq(reels.status, "ready"), sql`${document} @@ ${words}`))
    .orderBy(desc(sql`ts_rank(${document}, ${words})`), desc(reels.id))
    .limit(CANDIDATES);
  return rows.map((r) => r.id);
}

/** Reels closest in meaning, best first. */
async function byMeaning(db: Db, vector: number[]): Promise<number[]> {
  const rows = await db
    .select({ id: reels.id })
    .from(reels)
    .where(and(eq(reels.status, "ready"), isNotNull(reels.embedding)))
    .orderBy(cosineDistance(reels.embedding, vector))
    .limit(CANDIDATES);
  return rows.map((r) => r.id);
}

/** Merges ranked lists; an item near the top of either list ends up near the top. */
export function mergeRankings(lists: number[][]): number[] {
  const scores = new Map<number, number>();
  for (const list of lists) list.forEach((id, i) => scores.set(id, (scores.get(id) ?? 0) + 1 / (60 + i)));
  return [...scores].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

export interface SearchResult {
  /** Matching reels, best first. */
  ids: number[];
  /** False when OpenAI was unavailable, so loosely related reels may be included. */
  checked: boolean;
}

export async function searchReels(
  db: Db,
  rawQuery: string,
  ai: { embed: typeof embed; pick: typeof pickMatches } = { embed, pick: pickMatches },
): Promise<SearchResult> {
  const query = rawQuery.trim().slice(0, MAX_QUERY_LENGTH);
  if (!query) return { ids: [], checked: true };

  const [keyword, vector] = await Promise.all([
    byKeyword(db, query),
    ai.embed(query).catch((error: Error) => {
      console.error("Search could not use meaning, only keywords:", error.message);
      return null;
    }),
  ]);
  const meaning = vector ? await byMeaning(db, vector) : [];
  const ids = mergeRankings([meaning, keyword]).slice(0, CANDIDATES);
  if (ids.length === 0) return { ids, checked: vector !== null };

  const rows: Candidate[] = await db
    .select({
      id: reels.id, title: reels.title, summary: reels.summary, folder: folders.name, tags: reels.tags,
      mentions: reels.mentions, author: reels.author, onScreenText: reels.onScreenText, caption: reels.caption,
      transcript: reels.transcript,
    })
    .from(reels)
    .leftJoin(folders, eq(folders.id, reels.folderId))
    .where(inArray(reels.id, ids));
  rows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));

  try {
    const picked = await ai.pick(query, rows);
    return { ids: [...new Set(picked)].filter((id) => ids.includes(id)), checked: true };
  } catch (error) {
    console.error("Search results could not be checked:", (error as Error).message);
    // Every reel has some distance to any query, so without the check prefer reels that share a word with it.
    return { ids: keyword.length ? ids.filter((id) => keyword.includes(id)) : ids.slice(0, 5), checked: false };
  }
}
