CREATE SCHEMA "native_push";
--> statement-breakpoint
CREATE TABLE "native_push"."devices" (
	"id" text PRIMARY KEY NOT NULL,
	"actor_id" text NOT NULL,
	"provider" text DEFAULT 'fcm' NOT NULL,
	"token" text NOT NULL,
	"app_id" text,
	"app_version" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "native_devices_token_idx" ON "native_push"."devices" USING btree ("token");