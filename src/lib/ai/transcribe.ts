import { createReadStream } from "node:fs";
import { openai, TRANSCRIBE_MODEL } from "./client";

/** Returns null if this OpenAI project has no access to the transcription model. */
export async function transcribe(audioPath: string): Promise<string | null> {
  try {
    return await request(audioPath);
  } catch (error) {
    if ((error as { code?: string }).code !== "model_not_found") throw error;
    console.warn(`  Speech skipped: this OpenAI project cannot use ${TRANSCRIBE_MODEL}.`);
    return null;
  }
}

async function request(audioPath: string): Promise<string> {
  const result = await openai().audio.transcriptions.create({
    file: createReadStream(audioPath),
    model: TRANSCRIBE_MODEL,
  });
  return result.text.trim();
}
