import { eq, inArray } from "drizzle-orm";
import Link from "next/link";
import { Suspense } from "react";
import { reelCardColumns, ReelList } from "../../components/reel-list";
import { ownerDb, requireOwner } from "../owner";
import { folders, reels } from "../../db/schema";
import { allow } from "../../lib/rate-limit";
import { MAX_QUERY_LENGTH, searchReels } from "../../lib/search";

export const dynamic = "force-dynamic";
// Fact checks search the web, which takes a while.
export const maxDuration = 120;

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  await requireOwner();
  const { q } = await searchParams;
  const query = (Array.isArray(q) ? q[0] : q)?.trim().slice(0, MAX_QUERY_LENGTH) ?? "";
  return (
    <>
      <Link href="/" className="back">All folders</Link>
      {query ? (
        <Suspense key={query} fallback={<p role="status" className="empty">Looking through your reels...</p>}>
          <Results query={query} />
        </Suspense>
      ) : (
        <p className="empty">Describe the reel you remember, in your own words.</p>
      )}
    </>
  );
}

async function Results({ query }: { query: string }) {
  const database = await ownerDb();
  // Every search costs a little OpenAI credit.
  if (!(await allow(database, "search", 30, 1))) {
    return <p role="status" className="empty">That's a lot of searches at once. Wait a minute, then try again.</p>;
  }
  const { ids, checked } = await searchReels(database, query);
  const rows = ids.length
    ? await database
        .select({ ...reelCardColumns, folder: folders.name })
        .from(reels)
        .leftJoin(folders, eq(folders.id, reels.folderId))
        .where(inArray(reels.id, ids))
    : [];
  rows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));

  const heading =
    rows.length === 0 ? "No matching reels" : `${rows.length} ${rows.length === 1 ? "reel" : "reels"} found`;
  return (
    <>
      <h1 role="status">{heading}</h1>
      {!checked && (
        <p className="results-note">OpenAI could not be reached, so these results are less precise. Search again in a moment.</p>
      )}
      {rows.length === 0 ? (
        <p className="empty">
          Nothing you saved fits "{query}". Try fewer or different words. Reels still waiting to be read can't be found yet.
        </p>
      ) : (
        <ReelList reels={rows} />
      )}
    </>
  );
}
