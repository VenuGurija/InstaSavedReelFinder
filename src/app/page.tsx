import { asc, count, desc, eq, ne, sql } from "drizzle-orm";
import Link from "next/link";
import { AddLink } from "../components/add-link";
import { AutoRefresh } from "../components/auto-refresh";
import { DeleteReel, NewFolder, SupplyManually } from "../components/manage";
import { ShareHelp } from "../components/share-help";
import { ReadNow } from "../components/read-now";
import { isLocal, ownerDb } from "./owner";
import { RESTRICTED_MESSAGE } from "../lib/instagram/restricted";
import { maxVideoMb } from "../lib/limits";
import { folders, reels } from "../db/schema";
import { retryReel } from "./actions";

export const dynamic = "force-dynamic";

const STATUS = { pending: "Waiting", processing: "Reading", needs_help: "Couldn't read", ready: "Ready" };

export default async function Home() {
  const database = await ownerDb();
  const [folderList, queue] = await Promise.all([
    database
      .select({
        id: folders.id,
        name: folders.name,
        total: count(reels.id),
        covers: sql<number[]>`coalesce((array_agg(${reels.id} order by ${reels.processedAt} desc) filter (where ${reels.thumbnail} is not null))[1:4], '{}')`,
      })
      .from(folders)
      .leftJoin(reels, eq(reels.folderId, folders.id))
      .groupBy(folders.id)
      .orderBy(sql`max(${reels.processedAt}) desc nulls last`, asc(folders.name)),
    database
      .select({ id: reels.id, url: reels.url, shortcode: reels.shortcode, status: reels.status, error: reels.error })
      .from(reels)
      .where(ne(reels.status, "ready"))
      .orderBy(desc(reels.createdAt)),
  ]);
  const busy = queue.some((r) => r.status === "processing");
  const sorted = folderList.reduce((sum, f) => sum + f.total, 0);
  const used = folderList.filter((f) => f.total > 0).length;
  const waiting = queue.some((r) => r.status === "pending");

  return (
    <>
      <AddLink />

      {queue.length > 0 && (
        <section aria-labelledby="queue">
          <div className="section-head">
            <h2 id="queue">Not sorted yet</h2>
            {(waiting || busy) &&
              (isLocal() ? <ReadNow busy={busy} /> : <p className="note">Your PC reads these when it is on, every few hours.</p>)}
          </div>
          <ul className="queue">
            {queue.map((reel) => {
              const restricted = reel.status === "needs_help" && reel.error === RESTRICTED_MESSAGE;
              return (
                <li key={reel.id}>
                  <span className={`status ${reel.status}`}>{STATUS[reel.status]}</span>
                  <a href={reel.url} target="_blank" rel="noreferrer">{reel.shortcode}</a>
                  {restricted && <p className="reason">{reel.error}</p>}
                  {reel.error && !restricted && (
                    <details>
                      <summary>What went wrong</summary>
                      <p>{reel.error}</p>
                    </details>
                  )}
                  {(reel.status === "needs_help" || (reel.status === "pending" && reel.error)) && <SupplyManually id={reel.id} maxMb={maxVideoMb(isLocal())} open={restricted} />}
                  <div className="row-actions">
                    {reel.status === "needs_help" && !restricted && (
                      <form action={retryReel}>
                        <input type="hidden" name="id" value={reel.id} />
                        <button type="submit">Try again</button>
                      </form>
                    )}
                    {reel.status !== "processing" && <DeleteReel id={reel.id} />}
                  </div>
                </li>
              );
            })}
          </ul>
          {(waiting || busy) && <AutoRefresh seconds={isLocal() ? 4 : 60} />}
        </section>
      )}

      {!isLocal() && <ShareHelp />}

      <section aria-labelledby="folders">
        <div className="folders-head">
          <h2 id="folders">Folders</h2>
          {sorted > 0 && (
            <p className="muted">
              {sorted} {sorted === 1 ? "reel" : "reels"} sorted into {used} {used === 1 ? "folder" : "folders"}
            </p>
          )}
          <NewFolder />
        </div>
        {folderList.length === 0 ? (
          <p className="empty">No folders yet. Save a reel above, and a folder for its topic will appear here.</p>
        ) : (
          <ul className="folders">
            {folderList.map((folder) => (
              <li key={folder.id}>
                <Link href={`/folder/${folder.id}`}>
                  <span className={`cover n${folder.covers.length}`}>
                    {folder.covers.map((id) => <img key={id} src={`/thumb/${id}`} alt="" loading="lazy" />)}
                  </span>
                  <strong>{folder.name}</strong>
                  <span className="muted">{folder.total} {folder.total === 1 ? "reel" : "reels"}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
