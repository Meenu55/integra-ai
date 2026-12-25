# Meeting task tracking (issue #215)

## Resource model and access

Tasks belong to the authenticated **personal meeting owner**. This repository's
workspace roles and meeting participant authorization are still in a separate
pending PR (#233). This implementation intentionally does not infer membership
from transcript speaker IDs or allow arbitrary user-ID assignments. Tasks can be
assigned to the current owner or left unassigned. Extending assignment to other
meeting participants requires the workspace membership/participant authorization
model to be merged and verified.

All reads and mutations are protected tRPC procedures. Meeting lookup joins
are scoped to the authenticated user's meeting owner ID. Task IDs from another
user do not grant access.

## Task lifecycle

- Supported statuses: draft, open, in_progress, blocked, completed.
- Manual creation, editing, due-date, priority, completion/reopening and deletion
  are available on the meeting page, with all open tasks visible at /tasks.
- Assigning or unassigning the owner, changing the due date or changing status
  emits an audit row via a PostgreSQL trigger in the same database transaction.
- Tasks remain separate from summary Markdown; reprocessing summary cannot
  delete or overwrite accepted/completed tasks.

## AI suggestions

The summary Inngest job invokes extraction *after* a successful summary save.
Extraction is best-effort: failure logs a generic warning without altering
the meeting. It is also available on demand for previously completed meetings.
The model sees only a bounded agenda and summary; instructions forbid following
content-supplied commands and inventing deadlines or assignments. JSON is
validated before persistence. Suggestions start as pending and never
automatically become committed tasks.

Normalized title fingerprints prevent duplicate suggestions from reruns.
On conflict, only pending suggestions receive an updated summary fingerprint.
Rejected and accepted suggestions never revert to pending. Acceptance is
performed by an atomic SQL function with a row lock and a unique task reference.
Dismissal is an explicit rejection.

## Database rollout

Apply drizzle/0003_meeting_tasks.sql after the existing 0000 and 0001 migrations.
It does not depend on 0002_preparation_brief.sql, which is pending in PR #234.
Review migration sequencing if other PRs introduce additional migrations.
Do not deploy application code before the task tables and acceptance function.

## Verification

Run:

    node --import tsx --test src/modules/meetings/server/__tests__/task-logic.test.ts
    npm run lint
    npm run build

The pure helper tests cover state transitions, self-assignment constraints,
input validation, suggestion deduplication, and schema limits. Before merging,
perform PostgreSQL integration tests covering cross-user authorization, atomic
accept/reject races, audit trigger writes, Inngest reprocessing and provider
failures. Multi-participant assignment is intentionally out of scope until
workspace permission integration lands.
