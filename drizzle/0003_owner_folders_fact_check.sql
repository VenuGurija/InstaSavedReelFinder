CREATE TABLE "folder_aliases" (
	"key" text PRIMARY KEY NOT NULL,
	"folder_id" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "folders" ADD COLUMN "description" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "folders" ADD COLUMN "owner_made" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "reels" ADD COLUMN "ai_folder" text;--> statement-breakpoint
ALTER TABLE "reels" ADD COLUMN "fact_check" jsonb;--> statement-breakpoint
ALTER TABLE "folder_aliases" ADD CONSTRAINT "folder_aliases_folder_id_folders_id_fk" FOREIGN KEY ("folder_id") REFERENCES "public"."folders"("id") ON DELETE cascade ON UPDATE no action;