import {
  boolean, customType, index, integer, jsonb, pgEnum, pgTable, real, serial, text, timestamp, vector,
} from "drizzle-orm/pg-core";
import type { FactCheck } from "../lib/ai/fact-check";

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

export const reelStatus = pgEnum("reel_status", ["pending", "processing", "ready", "needs_help"]);

export const folders = pgTable("folders", {
  id: serial().primaryKey(),
  name: text().notNull().unique(),
  /** What the owner wants filed here, in their own words. Empty for folders the AI made. */
  description: text().notNull().default(""),
  /** Folders set up by the owner stay even when empty. */
  ownerMade: boolean("owner_made").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Former names of renamed and merged folders, so the AI's old habit still leads to the right place. */
export const folderAliases = pgTable("folder_aliases", {
  /** Compared without case, spaces or punctuation: see folderKey(). */
  key: text().primaryKey(),
  folderId: integer("folder_id").notNull().references(() => folders.id, { onDelete: "cascade" }),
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
    /** The folder the AI chose. Differs from the real one when the owner corrected it, which it learns from. */
    aiFolder: text("ai_folder"),
    factCheck: jsonb("fact_check").$type<FactCheck>(),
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
