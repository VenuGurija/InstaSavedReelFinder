// Checks that the AI picks sensible folders. Uses OpenAI (well under a cent). Run with: npm run check:folders
import { readEnvFile } from "../src/db/local";

for (const [name, value] of Object.entries(readEnvFile())) if (value) process.env[name] = value;
const { analyzeReel } = await import("../src/lib/ai/analyze");

const existing = ["Outdoor Adventure", "Cooking", "Claude Animation", "Money Management"];
// [caption, expected existing folder, or null when a new folder should be created]
const cases: [string, string | null][] = [
  ["August the ginger cat poses in a dress and bonnet made by grandma #WeeklyFluff", null],
  ["15 minute creamy garlic pasta, save this recipe!", "Cooking"],
  ["No-bake cheesecake in 5 steps", "Cooking"],
  ["I asked Claude to animate my logo with SVG and it nailed it. Prompt in comments", "Claude Animation"],
  ["3 Claude prompts for smooth motion graphics", "Claude Animation"],
  ["How I split my salary: 50/30/20 rule explained", "Money Management"],
  ["Index funds for beginners", "Money Management"],
  ["Hiking the Dolomites: 3 day hut to hut route", "Outdoor Adventure"],
  ["10 minute ab workout, no equipment", null],
  ["Excel shortcuts that save me an hour a day", null],
  ["Small bedroom makeover on a budget", null],
];

const results = await Promise.all(
  cases.map(async ([caption, expected]) => {
    const { analysis } = await analyzeReel({
      caption, author: "", transcript: "", framePaths: [], existingFolders: existing,
    });
    const ok = expected ? analysis.folder === expected : !existing.includes(analysis.folder);
    console.log(`${ok ? "ok   " : "WRONG"} ${analysis.folder.padEnd(22)} ${caption}`);
    return ok;
  }),
);
const right = results.filter(Boolean).length;
console.log(`${right} of ${results.length} correct`);
process.exitCode = right === results.length ? 0 : 1;
