import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { reelCardColumns, ReelList } from "../../../components/reel-list";
import { db } from "../../../db";
import { folders, reels } from "../../../db/schema";

export const dynamic = "force-dynamic";

export default async function FolderPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1 || id > 2_147_483_647) notFound();
  const [folder] = await db().select().from(folders).where(eq(folders.id, id));
  if (!folder) notFound();
  const list = await db()
    .select(reelCardColumns)
    .from(reels)
    .where(eq(reels.folderId, id))
    .orderBy(desc(reels.processedAt));

  return (
    <>
      <Link href="/" className="back">All folders</Link>
      <h1>{folder.name}</h1>
      <ReelList reels={list} />
    </>
  );
}
