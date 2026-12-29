import { eq } from "drizzle-orm";
import { isOwner, ownerDb } from "../../owner";
import { reels } from "../../../db/schema";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isOwner())) return new Response(null, { status: 401 });
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1 || id > 2_147_483_647) return new Response(null, { status: 404 });
  const database = await ownerDb();
  const [row] = await database.select({ image: reels.thumbnail }).from(reels).where(eq(reels.id, id));
  if (!row?.image) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(row.image), {
    headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=86400" },
  });
}
