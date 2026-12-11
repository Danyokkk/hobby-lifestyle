CREATE TABLE "hl"."push_subscription" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"user_agent" text DEFAULT '' NOT NULL,
	"last_nudge_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "hl"."goal" ADD COLUMN "library" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "hl"."goal" ADD COLUMN "library_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "hl"."practice" ADD COLUMN "reminded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "hl"."push_subscription" ADD CONSTRAINT "push_subscription_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "hl"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "push_endpoint_idx" ON "hl"."push_subscription" USING btree ("endpoint");--> statement-breakpoint
CREATE INDEX "push_user_idx" ON "hl"."push_subscription" USING btree ("user_id");