-- Undo 0005_activity_and_notifications (only if needed; the migration itself only adds).
-- Run by hand, then delete the 0005 row from hl.__drizzle_migrations so it can be applied again later.
DROP TABLE IF EXISTS "hl"."notification";
DROP TABLE IF EXISTS "hl"."activity";
ALTER TABLE "hl"."profile" DROP COLUMN IF EXISTS "notify_prefs";
ALTER TABLE "hl"."session" DROP COLUMN IF EXISTS "sign_in_method";
