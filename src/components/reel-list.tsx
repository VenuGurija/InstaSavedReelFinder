import { asc, sql } from "drizzle-orm";
import { ownerDb } from "../app/owner";
import { folders, reels as table, type Reel } from "../db/schema";
import type { FactCheck } from "../lib/ai/fact-check";
import { FactCheckButton, ManageReel } from "./manage";

export const reelCardColumns = {
  id: table.id,
  url: table.url,
  title: table.title,
  summary: table.summary,
  tags: table.tags,
  author: table.author,
  transcript: table.transcript,
  folderId: table.folderId,
  factCheck: table.factCheck,
  hasImage: sql<boolean>`${table.thumbnail} is not null`,
};

type ReelCard = Pick<Reel, Exclude<keyof typeof reelCardColumns, "hasImage">> & {
  hasImage: boolean;
  folder?: string | null;
};

export async function folderOptions() {
  const database = await ownerDb();
  return database.select({ id: folders.id, name: folders.name }).from(folders).orderBy(asc(sql`lower(${folders.name})`));
}

const VERDICTS = { supported: "Supported", misleading: "Misleading", false: "False", unclear: "Can't confirm" };

function FactCheckResult({ check }: { check: FactCheck }) {
  const date = new Date(check.checkedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  return (
    <section className="fact-check" aria-label="Fact check">
      {check.claims.length === 0 ? (
        <p>This reel makes no claims that can be checked.</p>
      ) : (
        <ul>
          {check.claims.map((claim) => (
            <li key={claim.claim}>
              <strong className={`verdict ${claim.verdict}`}>{VERDICTS[claim.verdict]}</strong> {claim.claim}
              <p className="muted">{claim.explanation}</p>
              {claim.sources.length > 0 && (
                <p className="muted">
                  Sources:{" "}
                  {claim.sources.map((source, i) => (
                    <span key={source.url}>
                      {i > 0 && ", "}
                      <a href={source.url} target="_blank" rel="noreferrer">{source.site}</a>
                    </span>
                  ))}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="muted">Checked by AI on {date}. It can be wrong, so open the sources before relying on it.</p>
    </section>
  );
}

export async function ReelList({ reels, viewing }: { reels: ReelCard[]; viewing?: number }) {
  const options = await folderOptions();
  return (
    <ul className="reels">
      {reels.map((reel) => (
        <li key={reel.id}>
          <a href={reel.url} target="_blank" rel="noreferrer" className="thumb" aria-label={`Open "${reel.title}" on Instagram`}>
            {reel.hasImage ? <img src={`/thumb/${reel.id}`} alt="" loading="lazy" /> : <span className="no-image">No preview</span>}
          </a>
          <div>
            <h2><a href={reel.url} target="_blank" rel="noreferrer">{reel.title}</a></h2>
            <p className="muted">
              {[reel.folder && `In ${reel.folder}`, reel.author && `@${reel.author}`].filter(Boolean).join(", ")}
            </p>
            <p>{reel.summary}</p>
            {reel.transcript === null && (
              <p className="muted">
                {reel.hasImage ? "Based on the caption and video only; speech was not read." : "Based only on the text you added."}
              </p>
            )}
            <p className="tags">{reel.tags.join(", ")}</p>
            {reel.factCheck && <FactCheckResult check={reel.factCheck} />}
            <FactCheckButton id={reel.id} checked={reel.factCheck !== null} />
            <ManageReel id={reel.id} folderId={reel.folderId} folders={options} viewing={viewing} />
          </div>
        </li>
      ))}
    </ul>
  );
}
