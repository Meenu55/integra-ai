-- Apply before deploying the deletion confirmation and nullable agent reads.
ALTER TABLE "meetings"
  DROP CONSTRAINT "meetings_agent_id_agents_id_fk",
  ALTER COLUMN "agent_id" DROP NOT NULL,
  ADD CONSTRAINT "meetings_agent_id_agents_id_fk"
    FOREIGN KEY ("agent_id") REFERENCES "agents" ("id") ON DELETE SET NULL;
