CREATE TABLE "hl"."activity" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"props" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"device" text,
	"ip" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hl"."notification" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"key" text NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"href" text DEFAULT '/today' NOT NULL,
	"data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "hl"."profile" ADD COLUMN "notify_prefs" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "hl"."session" ADD COLUMN "sign_in_method" text;--> statement-breakpoint
ALTER TABLE "hl"."activity" ADD CONSTRAINT "activity_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "hl"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hl"."notification" ADD CONSTRAINT "notification_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "hl"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "activity_user_at_idx" ON "hl"."activity" USING btree ("user_id","at");--> statement-breakpoint
CREATE INDEX "activity_kind_at_idx" ON "hl"."activity" USING btree ("kind","at");--> statement-breakpoint
CREATE INDEX "activity_at_idx" ON "hl"."activity" USING btree ("at");--> statement-breakpoint
CREATE UNIQUE INDEX "notification_user_key_idx" ON "hl"."notification" USING btree ("user_id","key");--> statement-breakpoint
CREATE INDEX "notification_user_created_idx" ON "hl"."notification" USING btree ("user_id","created_at");