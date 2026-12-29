import { EMBEDDING_MODEL, openai } from "./client";

export async function embed(text: string): Promise<number[]> {
  const result = await openai().embeddings.create({ model: EMBEDDING_MODEL, input: text, dimensions: 1536 });
  return result.data[0]!.embedding;
}

export interface ReelText {
  title: string;
  summary: string;
  folder: string;
  tags: string[];
  mentions: string[];
  caption: string;
  transcript: string | null;
}

/** The text that represents a reel in meaning-based search. */
export function reelText(reel: ReelText): string {
  return [
    reel.title,
    reel.summary,
    `Folder: ${reel.folder}`,
    `Tags: ${reel.tags.join(", ")}`,
    `Mentions: ${reel.mentions.join(", ")}`,
    reel.caption.slice(0, 3_000),
    (reel.transcript ?? "").slice(0, 6_000),
  ].join("\n");
}
