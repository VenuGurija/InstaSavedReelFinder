// Checks plain-English search on sample reels in a scratch database. Uses OpenAI (well under a cent).
// Run with: npm run check:search
import { eq } from "drizzle-orm";
import { readEnvFile } from "../src/db/local";
import { folders, reels } from "../src/db/schema";
import { scratchDatabase } from "../tests/scratch-db";

for (const [name, value] of Object.entries(readEnvFile())) if (value) process.env[name] = value;
const { embed, reelText } = await import("../src/lib/ai/embed");
const { searchReels } = await import("../src/lib/search");

// key: [folder, title, summary, tags]
const samples: Record<string, [string, string, string, string[]]> = {
  logo: ["Claude Animation", "Animate a logo with Claude", "Asks Claude for SVG code that draws a logo stroke by stroke.", ["claude", "svg", "animation"]],
  motion: ["Claude Animation", "Four motion rules for Claude", "Rules to paste into Claude so interface animations feel smooth.", ["claude", "motion design", "easing"]],
  claudeXl: ["AI Productivity", "Claude builds an Excel budget", "Uses Claude to create a spreadsheet with formulas for monthly expenses.", ["claude", "excel", "budget"]],
  blender: ["3D Art", "Walk cycle in Blender", "Animates a cartoon fox walking, using keyframes in Blender.", ["blender", "3d", "animation"]],
  noodles: ["Cooking", "Ten-minute garlic noodles", "Quick weeknight noodles with butter, garlic and soy sauce.", ["noodles", "garlic", "quick dinner"]],
  cake: ["Cooking", "No-bake mango cheesecake", "A chilled cheesecake set with gelatine; no oven needed.", ["dessert", "mango", "no bake"]],
  biryani: ["Cooking", "Hyderabadi chicken biryani", "Layers marinated chicken and rice and cooks them sealed on low heat.", ["biryani", "chicken", "indian food"]],
  salary: ["Money Management", "The 50/30/20 salary split", "Splits take-home pay into needs, wants and savings.", ["budgeting", "salary", "savings"]],
  index: ["Money Management", "Index funds for beginners", "Explains low-cost index funds and monthly SIP investing.", ["investing", "index funds", "sip"]],
  abs: ["Fitness", "Ten-minute core workout", "Planks, dead bugs and leg raises on a mat, no equipment.", ["abs", "home workout"]],
  back: ["Fitness", "Fix desk back pain", "Three stretches for a stiff lower back after sitting all day.", ["stretching", "back pain", "posture"]],
  bali: ["Travel", "Five quiet beaches in Bali", "Lesser-known beaches with directions and best times to visit.", ["bali", "beach", "travel tips"]],
};
const cases: [string, string[]][] = [
  ["show me animation with claude", ["logo", "motion"]],
  ["claude", ["logo", "motion", "claudeXl"]],
  ["cooking reels", ["noodles", "cake", "biryani"]],
  ["something sweet I can make without an oven", ["cake"]],
  ["that rice and chicken recipe", ["biryani"]],
  ["how do I divide my pay every month", ["salary"]],
  ["where should I invest as a newbie", ["index"]],
  ["my back hurts from sitting", ["back"]],
  ["exercise at home", ["abs", "back"]],
  ["claud animaton", ["logo", "motion"]],
  ["the fox one", ["blender"]],
  ["holiday ideas by the sea", ["bali"]],
  ["car engine repair", []],
  ["knitting patterns", []],
];

const db = await scratchDatabase("reels_test_check");
try {
  const keys = Object.keys(samples);
  const vectors = await Promise.all(
    Object.values(samples).map(([folder, title, summary, tags]) =>
      embed(reelText({ folder, title, summary, tags, mentions: [], caption: "", transcript: "" })),
    ),
  );
  for (const [i, key] of keys.entries()) {
    const [folder, title, summary, tags] = samples[key]!;
    await db.insert(folders).values({ name: folder }).onConflictDoNothing();
    const [row] = await db.select().from(folders).where(eq(folders.name, folder));
    await db.insert(reels).values({
      shortcode: key, url: key, status: "ready", folderId: row!.id, title, summary, tags, embedding: vectors[i],
    });
  }
  const names = new Map((await db.select({ id: reels.id, key: reels.shortcode }).from(reels)).map((r) => [r.id, r.key]));
  let right = 0;
  const results = await Promise.all(
    cases.map(async ([query, expected]) => {
      const started = Date.now();
      const { ids, checked } = await searchReels(db, query);
      return { query, expected, found: ids.map((id) => names.get(id)!), checked, ms: Date.now() - started };
    }),
  );
  for (const { query, expected, found, checked, ms } of results) {
    const ok = checked && [...found].sort().join() === [...expected].sort().join();
    if (ok) right++;
    console.log(`${ok ? "ok   " : "WRONG"} ${query}  ->  ${found.join(", ") || "none"}${ok ? "" : `   (expected ${expected.join(", ") || "none"})`}  ${ms}ms`);
  }
  console.log(`${right} of ${results.length} correct`);
  process.exitCode = right === results.length ? 0 : 1;
} finally {
  await db.$client.end();
}
