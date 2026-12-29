import { EMBEDDING_MODEL, openai } from "./client";

export async function embed(text: string): Promise<number[]> {
  const result = await openai().embeddings.create({ model: EMBEDDING_MODEL, input: text, dimensions: 1536 });
  return result.data[0]!.embedding;
}
