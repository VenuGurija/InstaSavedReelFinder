import OpenAI from "openai";

let client: OpenAI | undefined;

export function openai(): OpenAI {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY is missing. Copy .env.example to .env.local and add your key.");
  }
  return (client ??= new OpenAI({ timeout: 90_000, maxRetries: 2 }));
}

export const VISION_MODEL = process.env.VISION_MODEL ?? "gpt-6-luna";
export const SEARCH_MODEL = process.env.SEARCH_MODEL ?? "gpt-6-luna";
export const TRANSCRIBE_MODEL = process.env.TRANSCRIBE_MODEL ?? "gpt-transcribe";
export const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL ?? "text-embedding-3-small";
export const FACT_CHECK_MODEL = process.env.FACT_CHECK_MODEL ?? "gpt-6-luna";
