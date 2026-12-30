// Checks that the AI picks sensible folders. Uses OpenAI (well under a cent). Run with: npm run check:folders
import { readEnvFile } from "../src/db/local";

for (const [name, value] of Object.entries(readEnvFile())) if (value) process.env[name] = value;
const { analyzeReel } = await import("../src/lib/ai/analyze");

const trufine =
  "My business, trufinefoods: we sell dehydrated vegetable, fruit and herb powders, retail and bulk, from India. " +
  "Save anything I can use to grow it, mostly AI: automating sales, marketing, customer messages or orders, " +
  "product photos and ads, plus packaging, export and expansion ideas.";
const plain = (name: string) => ({ name, description: "" });
const existing = [
  ...["Outdoor Adventure", "Cooking", "Claude Animation", "Money Management", "Game Development", "Work Tools"].map(plain),
  { name: "Trufine", description: trufine },
];
// The owner moved these by hand, which should teach that spreadsheet reels belong in Work Tools.
const corrections = [
  { reel: "Five Google Sheets formulas (spreadsheets, formulas)", suggested: "Productivity", chosen: "Work Tools" },
  { reel: "Clean messy data in Excel (excel, data)", suggested: "Data Analysis", chosen: "Work Tools" },
];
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
  ["Small bedroom makeover on a budget", null],
  ["12 rendering techniques for an AI-made snow rally game", "Game Development"],
  // Learned from corrections
  ["Excel shortcuts that save me an hour a day", "Work Tools"],
  // Fits the owner's description
  ["Build an AI agent that answers customer WhatsApp messages and takes orders for your shop", "Trufine"],
  ["Turn one product photo into 10 studio ads with this free AI tool", "Trufine"],
  ["How small food brands get their first export order from India", "Trufine"],
  ["AI cold email system that books bulk buyers on autopilot", "Trufine"],
];

const results = await Promise.all(
  cases.map(async ([caption, expected]) => {
    const { analysis } = await analyzeReel({
      caption, author: "", transcript: "", framePaths: [], filing: { folders: existing, corrections },
    });
    const ok = expected ? analysis.folder === expected : !existing.some((f) => f.name === analysis.folder);
    console.log(`${ok ? "ok   " : "WRONG"} ${analysis.folder.padEnd(22)} ${caption}`);
    return ok;
  }),
);
const right = results.filter(Boolean).length;
console.log(`${right} of ${results.length} correct`);
process.exitCode = right === results.length ? 0 : 1;
