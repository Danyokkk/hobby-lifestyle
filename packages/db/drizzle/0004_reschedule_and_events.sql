CREATE TABLE "hl"."event" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"props" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "hl"."practice" ADD COLUMN "moved_from" date;--> statement-breakpoint
ALTER TABLE "hl"."practice" ADD COLUMN "moved_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "event_name_at_idx" ON "hl"."event" USING btree ("name","at");