import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

/** Runs a program without a shell, so link text can never be executed as a command. */
export async function run(file: string, args: string[], timeoutMs: number): Promise<string> {
  try {
    const { stdout } = await execFileAsync(file, args, {
      timeout: timeoutMs,
      maxBuffer: 64 * 1024 * 1024,
      windowsHide: true,
    });
    return stdout;
  } catch (error) {
    const e = error as { stderr?: string; killed?: boolean; message: string };
    if (e.killed) throw new Error(`Timed out after ${timeoutMs / 1000}s`);
    const lines = (e.stderr ?? "").trim().split(/\r?\n/).filter(Boolean);
    throw new Error(lines.slice(-3).join(" ") || e.message);
  }
}
