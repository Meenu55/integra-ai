-- Apply before deploying the nullable-agent reads and deletion confirmation.
-- Resolve only the single-column meetings.agent_id -> agents.id relationship.
DO $migration$
DECLARE
  fk_name name;
BEGIN
  LOCK TABLE meetings IN ACCESS EXCLUSIVE MODE;

  SELECT c.conname INTO STRICT fk_name
  FROM pg_catalog.pg_constraint AS c
  JOIN pg_catalog.pg_attribute AS source
    ON source.attrelid = c.conrelid AND source.attname = 'agent_id'
  JOIN pg_catalog.pg_attribute AS target
    ON target.attrelid = c.confrelid AND target.attname = 'id'
  WHERE c.contype = 'f'
    AND c.conrelid = 'meetings'::regclass
    AND c.confrelid = 'agents'::regclass
    AND c.conkey = ARRAY[source.attnum]
    AND c.confkey = ARRAY[target.attnum];

  EXECUTE format(
    'ALTER TABLE meetings
       DROP CONSTRAINT %I,
       ALTER COLUMN agent_id DROP NOT NULL,
       ADD CONSTRAINT %I FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE SET NULL',
    fk_name, fk_name
  );
END;
$migration$;
