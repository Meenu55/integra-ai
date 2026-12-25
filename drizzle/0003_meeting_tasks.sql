-- Issue #215. Independent of the pending preparation-brief migration 0002.
CREATE TYPE meeting_task_status AS ENUM ('draft', 'open', 'in_progress', 'blocked', 'completed');
CREATE TYPE meeting_task_priority AS ENUM ('low', 'medium', 'high');
CREATE TYPE meeting_suggestion_status AS ENUM ('pending', 'accepted', 'rejected');

CREATE TABLE meeting_task_suggestions (
  id text PRIMARY KEY,
  meeting_id text NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  owner_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  source_key text NOT NULL,
  summary_hash text NOT NULL,
  title text NOT NULL,
  description text,
  priority meeting_task_priority NOT NULL DEFAULT 'medium',
  status meeting_suggestion_status NOT NULL DEFAULT 'pending',
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now(),
  UNIQUE (meeting_id, source_key)
);
CREATE INDEX meeting_task_suggestions_owner_idx ON meeting_task_suggestions (owner_id, meeting_id, status);

CREATE TABLE meeting_tasks (
  id text PRIMARY KEY,
  meeting_id text NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  owner_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  assignee_id text REFERENCES "user"(id) ON DELETE SET NULL,
  suggestion_id text UNIQUE REFERENCES meeting_task_suggestions(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text,
  status meeting_task_status NOT NULL DEFAULT 'open',
  priority meeting_task_priority NOT NULL DEFAULT 'medium',
  due_at timestamp,
  completed_at timestamp,
  changed_by text NOT NULL REFERENCES "user"(id),
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now(),
  CONSTRAINT meeting_task_completed_timestamp CHECK (status = 'completed' OR completed_at IS NULL)
);
CREATE INDEX meeting_tasks_owner_status_idx ON meeting_tasks (owner_id, status, due_at);
CREATE INDEX meeting_tasks_meeting_idx ON meeting_tasks (meeting_id);

CREATE TABLE meeting_task_audit (
  id text PRIMARY KEY DEFAULT md5(random()::text || clock_timestamp()::text),
  task_id text NOT NULL REFERENCES meeting_tasks(id) ON DELETE CASCADE,
  changed_by text NOT NULL REFERENCES "user"(id),
  field text NOT NULL,
  old_value text,
  new_value text,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX meeting_task_audit_task_idx ON meeting_task_audit (task_id, created_at);

-- The database records assignee/due-date/status changes in the same transaction as the edit.
CREATE OR REPLACE FUNCTION audit_meeting_task_update() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.owner_id IS DISTINCT FROM OLD.owner_id OR NEW.meeting_id IS DISTINCT FROM OLD.meeting_id THEN
    RAISE EXCEPTION 'Task ownership and meeting cannot be changed';
  END IF;
  IF NEW.assignee_id IS DISTINCT FROM OLD.assignee_id THEN
    INSERT INTO meeting_task_audit(task_id, changed_by, field, old_value, new_value)
    VALUES (NEW.id, NEW.changed_by, 'assignee_id', OLD.assignee_id, NEW.assignee_id);
  END IF;
  IF NEW.due_at IS DISTINCT FROM OLD.due_at THEN
    INSERT INTO meeting_task_audit(task_id, changed_by, field, old_value, new_value)
    VALUES (NEW.id, NEW.changed_by, 'due_at', OLD.due_at::text, NEW.due_at::text);
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO meeting_task_audit(task_id, changed_by, field, old_value, new_value)
    VALUES (NEW.id, NEW.changed_by, 'status', OLD.status::text, NEW.status::text);
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER audit_meeting_task_update_trigger
AFTER UPDATE ON meeting_tasks
FOR EACH ROW EXECUTE FUNCTION audit_meeting_task_update();

-- Trigger only knows the stored changed_by; the API must bind it to the authenticated user.
-- Do not grant direct client table write access in future RLS configurations.


-- Accept a suggestion and create its task atomically. Replays cannot create a second task.
CREATE OR REPLACE FUNCTION accept_meeting_task_suggestion(
  p_id text, p_actor text, p_title text, p_description text,
  p_priority meeting_task_priority, p_due_at timestamp, p_assignee text
) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v_row meeting_task_suggestions%ROWTYPE;
  v_task_id text;
BEGIN
  SELECT s.* INTO v_row FROM meeting_task_suggestions s
  INNER JOIN meetings m ON m.id = s.meeting_id AND m.user_id = p_actor
  WHERE s.id = p_id AND s.owner_id = p_actor FOR UPDATE OF s;
  IF NOT FOUND THEN RAISE EXCEPTION 'Suggestion not found or access denied'; END IF;
  IF v_row.status <> 'pending' THEN RAISE EXCEPTION 'Suggestion has already been resolved'; END IF;
  IF p_assignee IS NOT NULL AND p_assignee <> p_actor THEN
    RAISE EXCEPTION 'Only self-assignment is available in personal mode';
  END IF;
  IF trim(p_title) = '' OR length(p_title) > 240 THEN
    RAISE EXCEPTION 'Invalid title';
  END IF;
  v_task_id := md5(random()::text || clock_timestamp()::text);
  INSERT INTO meeting_tasks (id, meeting_id, owner_id, assignee_id, suggestion_id,
    title, description, status, priority, due_at, changed_by)
  VALUES (v_task_id, v_row.meeting_id, p_actor, p_assignee, v_row.id,
    p_title, p_description, 'open', p_priority, p_due_at, p_actor);
  UPDATE meeting_task_suggestions SET status = 'accepted', updated_at = now()
  WHERE id = v_row.id;
  RETURN v_task_id;
END;
$$;
