import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "../../../db";
import { folders, reels } from "../../../db/schema";

export const dynamic = "force-dynamic";

export default async function FolderPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1 || id > 2_147_483_647) notFound();
  const [folder] = await db().select().from(folders).where(eq(folders.id, id));
  if (!folder) notFound();
  const list = await db()
    .select({
      id: reels.id, url: reels.url, title: reels.title, summary: reels.summary, tags: reels.tags, author: reels.author,
      transcript: reels.transcript,
    })
    .from(reels)
    .where(eq(reels.folderId, id))
    .orderBy(desc(reels.processedAt));

  return (
    <>
      <Link href="/" className="back">All folders</Link>
      <h1>{folder.name}</h1>
      <ul className="reels">
        {list.map((reel) => (
          <li key={reel.id}>
            <a href={reel.url} target="_blank" rel="noreferrer" className="thumb" aria-label={`Open "${reel.title}" on Instagram`}>
              <img src={`/thumb/${reel.id}`} alt="" loading="lazy" />
            </a>
            <div>
              <h2><a href={reel.url} target="_blank" rel="noreferrer">{reel.title}</a></h2>
              {reel.author && <p className="muted">@{reel.author}</p>}
              <p>{reel.summary}</p>
              {reel.transcript === null && <p className="muted">Based on the caption and video only; speech was not read.</p>}
              <p className="tags">{reel.tags.join(", ")}</p>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
