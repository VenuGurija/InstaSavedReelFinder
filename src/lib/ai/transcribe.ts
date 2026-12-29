import { createReadStream } from "node:fs";
import { openai, TRANSCRIBE_MODEL } from "./client";

export async function transcribe(audioPath: string): Promise<string> {
  const result = await openai().audio.transcriptions.create({
    file: createReadStream(audioPath),
    model: TRANSCRIBE_MODEL,
  });
  return result.text.trim();
}
