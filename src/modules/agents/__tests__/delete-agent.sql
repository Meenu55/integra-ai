-- Run with psql -v ON_ERROR_STOP=1 -f src/modules/agents/__tests__/delete-agent.sql
-- Temporary tables shadow application tables and reproduce the original FK.
BEGIN;
CREATE TEMP TABLE agents (id text PRIMARY KEY);
CREATE TEMP TABLE meetings (
  id text PRIMARY KEY,
  agent_id text NOT NULL CONSTRAINT meetings_agent_id_agents_id_fk
    REFERENCES agents(id) ON DELETE CASCADE,
  status text,
  summary text,
  transcript_url text,
  started_at timestamp,
  ended_at timestamp
);
INSERT INTO agents VALUES ('agent-193');
INSERT INTO meetings VALUES (
  'meeting-193', 'agent-193', 'completed', 'Planning notes', 'https://example.org/transcript',
  '2026-01-01 09:00', '2026-01-01 09:30'
);

\ir ../../../../drizzle/0002_preserve_meetings.sql

DELETE FROM agents WHERE id = 'agent-193';
DO $$
BEGIN
  IF EXISTS (SELECT FROM agents WHERE id = 'agent-193') OR NOT EXISTS (
    SELECT FROM meetings
    WHERE id = 'meeting-193' AND agent_id IS NULL AND status = 'completed'
      AND summary = 'Planning notes' AND transcript_url = 'https://example.org/transcript'
      AND started_at = timestamp '2026-01-01 09:00'
      AND ended_at = timestamp '2026-01-01 09:30'
      AND ended_at - started_at = interval '30 minutes'
  ) THEN
    RAISE EXCEPTION 'Deleting the agent did not preserve completed meeting history';
  END IF;
END $$;
ROLLBACK;
