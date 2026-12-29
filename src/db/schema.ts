import {
  boolean, customType, index, integer, pgEnum, pgTable, real, serial, text, timestamp, vector,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

export const reelStatus = pgEnum("reel_status", ["pending", "processing", "ready", "needs_help"]);

export const folders = pgTable("folders", {
  id: serial().primaryKey(),
  name: text().notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const reels = pgTable(
  "reels",
  {
    id: serial().primaryKey(),
    shortcode: text().notNull().unique(),
    url: text().notNull(),
    status: reelStatus().notNull().default("pending"),
    error: text(),
    attempts: integer().notNull().default(0),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    folderId: integer("folder_id").references(() => folders.id, { onDelete: "set null" }),
    /** True once the owner chose the folder; the worker then never changes it. */
    folderLocked: boolean("folder_locked").notNull().default(false),
    /** Text and video supplied by the owner when Instagram blocked the reel. Cleared after processing. */
    manualText: text("manual_text"),
    manualVideo: bytea("manual_video"),
    title: text(),
    summary: text(),
    tags: text().array().notNull().default([]),
    mentions: text().array().notNull().default([]),
    onScreenText: text("on_screen_text"),
    author: text(),
    caption: text(),
    transcript: text(),
    durationSeconds: real("duration_seconds"),
    thumbnail: bytea(),
    embedding: vector({ dimensions: 1536 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (t) => [index().on(t.status), index().on(t.folderId)],
);

/** Counts recent sign-in attempts and searches. In the database because hosted requests share no memory. */
export const rateLimits = pgTable("rate_limits", {
  key: text().primaryKey(),
  hits: integer().notNull(),
  resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
});

export type Reel = typeof reels.$inferSelect;
