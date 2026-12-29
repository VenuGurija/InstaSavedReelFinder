import OpenAI from "openai";

let client: OpenAI | undefined;

export function openai(): OpenAI {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY is missing. Copy .env.example to .env.local and add your key.");
  }
  return (client ??= new OpenAI({ timeout: 90_000, maxRetries: 2 }));
}

export const VISION_MODEL = process.env.VISION_MODEL ?? "gpt-6-luna";
export const TRANSCRIBE_MODEL = process.env.TRANSCRIBE_MODEL ?? "gpt-transcribe";
