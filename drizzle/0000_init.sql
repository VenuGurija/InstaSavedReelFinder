CREATE EXTENSION IF NOT EXISTS vector;--> statement-breakpoint
CREATE TYPE "public"."reel_status" AS ENUM('pending', 'processing', 'ready', 'needs_help');--> statement-breakpoint
CREATE TABLE "folders" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "folders_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "reels" (
	"id" serial PRIMARY KEY NOT NULL,
	"shortcode" text NOT NULL,
	"url" text NOT NULL,
	"status" "reel_status" DEFAULT 'pending' NOT NULL,
	"error" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"claimed_at" timestamp with time zone,
	"folder_id" integer,
	"title" text,
	"summary" text,
	"tags" text[] DEFAULT '{}' NOT NULL,
	"mentions" text[] DEFAULT '{}' NOT NULL,
	"on_screen_text" text,
	"author" text,
	"caption" text,
	"transcript" text,
	"duration_seconds" real,
	"thumbnail" "bytea",
	"embedding" vector(1536),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	CONSTRAINT "reels_shortcode_unique" UNIQUE("shortcode")
);
--> statement-breakpoint
ALTER TABLE "reels" ADD CONSTRAINT "reels_folder_id_folders_id_fk" FOREIGN KEY ("folder_id") REFERENCES "public"."folders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reels_status_index" ON "reels" USING btree ("status");--> statement-breakpoint
CREATE INDEX "reels_folder_id_index" ON "reels" USING btree ("folder_id");