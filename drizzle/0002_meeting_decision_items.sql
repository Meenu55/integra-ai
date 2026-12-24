CREATE TYPE "decision_item_type" AS ENUM ('decision', 'question');
CREATE TYPE "decision_item_status" AS ENUM ('suggested', 'open', 'resolved');

CREATE TABLE "meeting_decision_items" (
  "id" text PRIMARY KEY,
  "meeting_id" text NOT NULL REFERENCES "meetings"("id") ON DELETE CASCADE,
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "type" "decision_item_type" NOT NULL,
  "text" text NOT NULL,
  "status" "decision_item_status" DEFAULT 'suggested' NOT NULL,
  "owner_name" text,
  "owner_user_id" text REFERENCES "user"("id") ON DELETE SET NULL,
  "source_evidence" text,
  "confidence" real,
  "dedup_key" text NOT NULL,
  "resolved_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL,
  CONSTRAINT "meeting_decision_items_confidence_range"
    CHECK ("confidence" IS NULL OR ("confidence" >= 0 AND "confidence" <= 1))
);

CREATE UNIQUE INDEX "meeting_decision_items_meeting_dedup_idx"
  ON "meeting_decision_items" ("meeting_id", "dedup_key");
CREATE INDEX "meeting_decision_items_user_status_idx"
  ON "meeting_decision_items" ("user_id", "status");
CREATE INDEX "meeting_decision_items_meeting_idx"
  ON "meeting_decision_items" ("meeting_id");
