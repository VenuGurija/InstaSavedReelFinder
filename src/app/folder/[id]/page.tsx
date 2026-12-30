import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EditFolder } from "../../../components/manage";
import { folderOptions, reelCardColumns, ReelList } from "../../../components/reel-list";
import { ownerDb } from "../../owner";
import { folders, reels } from "../../../db/schema";

export const dynamic = "force-dynamic";
// Fact checks search the web, which takes a while.
export const maxDuration = 120;

export default async function FolderPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1 || id > 2_147_483_647) notFound();
  const database = await ownerDb();
  const [folder] = await database.select().from(folders).where(eq(folders.id, id));
  if (!folder) notFound();
  const list = await database
    .select(reelCardColumns)
    .from(reels)
    .where(eq(reels.folderId, id))
    .orderBy(desc(reels.processedAt));

  return (
    <>
      <Link href="/" className="back">All folders</Link>
      <div className="folder-head">
        <h1>{folder.name}</h1>
        {folder.description && <p className="description">{folder.description}</p>}
        <EditFolder
          key={id}
          folder={{ id, name: folder.name, description: folder.description }}
          empty={list.length === 0}
          others={(await folderOptions()).filter((f) => f.id !== id)}
        />
      </div>
      {list.length === 0 && <p className="empty">Nothing here yet. New reels that fit are filed here when they are read.</p>}
      <ReelList reels={list} viewing={id} />
    </>
  );
}
