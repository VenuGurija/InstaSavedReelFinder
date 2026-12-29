ALTER TABLE "reels" ADD COLUMN "folder_locked" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "reels" ADD COLUMN "manual_text" text;--> statement-breakpoint
ALTER TABLE "reels" ADD COLUMN "manual_video" "bytea";