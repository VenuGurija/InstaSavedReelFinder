import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AddLink } from "../../components/add-link";
import { resolveReelUrl, splitLinks, type ReelRef } from "../../lib/instagram/url";
import { addReel } from "../../lib/queue";
import { isOwner, ownerDb } from "../owner";

export const dynamic = "force-dynamic";

type Params = Record<"title" | "text" | "url", string | string[] | undefined>;

/** Opened by the phone's share menu, with the reel's link somewhere in the shared text. */
export default async function SharePage({ searchParams }: { searchParams: Promise<Params> }) {
  const { title, text, url } = await searchParams;
  const shared = [url, text, title].flat().filter(Boolean).join(" ").slice(0, 5_000);
  // Keeps the shared link through signing in.
  if (!(await isOwner())) redirect(`/login?next=${encodeURIComponent(`/share?text=${encodeURIComponent(shared)}`)}`);

  let reel: ReelRef | null = null;
  for (const link of splitLinks(shared).filter((part) => part.includes("instagram.com/")).slice(0, 3)) {
    reel ??= await resolveReelUrl(link);
  }
  if (!reel) {
    return (
      <>
        <h1>No reel link found</h1>
        <p className="empty">What you shared doesn't contain a link to a reel or post. Copy the link and paste it here.</p>
        <AddLink />
      </>
    );
  }
  // A phone's share menu opens this page itself. If another website linked here, ask before saving.
  if ((await headers()).get("sec-fetch-site") === "cross-site") {
    return (
      <>
        <h1>Save this reel?</h1>
        <AddLink initial={reel.url} />
      </>
    );
  }
  const added = await addReel(await ownerDb(), reel);
  return (
    <>
      <h1 role="status">{added ? "Saved" : "Already saved"}</h1>
      <p className="empty">
        {added
          ? "Your PC reads it at its next check, then files it in a folder. You can go back to Instagram."
          : "This reel was already in your list, so nothing changed."}
      </p>
      <p><Link href="/">See all folders</Link></p>
    </>
  );
}
