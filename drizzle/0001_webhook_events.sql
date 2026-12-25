CREATE TABLE "webhook_events" (
  "event_id" text PRIMARY KEY,
  "created_at" timestamp DEFAULT now() NOT NULL
);
