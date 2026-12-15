CREATE SCHEMA "inbox";
--> statement-breakpoint
CREATE TABLE "inbox"."notifications" (
	"id" text PRIMARY KEY NOT NULL,
	"actor_id" text NOT NULL,
	"source" text NOT NULL,
	"group_key" text,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"url" text,
	"count" integer DEFAULT 1 NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "inbox_notifications_actor_idx" ON "inbox"."notifications" USING btree ("actor_id","read_at","updated_at");--> statement-breakpoint
CREATE INDEX "inbox_notifications_group_idx" ON "inbox"."notifications" USING btree ("actor_id","source","group_key");