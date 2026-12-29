import { reels as table, type Reel } from "../db/schema";

export const reelCardColumns = {
  id: table.id,
  url: table.url,
  title: table.title,
  summary: table.summary,
  tags: table.tags,
  author: table.author,
  transcript: table.transcript,
};

type ReelCard = Pick<Reel, keyof typeof reelCardColumns> & { folder?: string | null };

export function ReelList({ reels }: { reels: ReelCard[] }) {
  return (
    <ul className="reels">
      {reels.map((reel) => (
        <li key={reel.id}>
          <a href={reel.url} target="_blank" rel="noreferrer" className="thumb" aria-label={`Open "${reel.title}" on Instagram`}>
            <img src={`/thumb/${reel.id}`} alt="" loading="lazy" />
          </a>
          <div>
            <h2><a href={reel.url} target="_blank" rel="noreferrer">{reel.title}</a></h2>
            <p className="muted">
              {[reel.folder && `In ${reel.folder}`, reel.author && `@${reel.author}`].filter(Boolean).join(", ")}
            </p>
            <p>{reel.summary}</p>
            {reel.transcript === null && <p className="muted">Based on the caption and video only; speech was not read.</p>}
            <p className="tags">{reel.tags.join(", ")}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
