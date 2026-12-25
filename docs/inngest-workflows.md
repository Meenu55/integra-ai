# Inngest Background Event Processing and Summarizer Workflow

Integra.AI uses [Inngest](https://www.inngest.com/) for asynchronous post-meeting transcript processing and AI summary generation. When a meeting's transcription is ready (or when an eligible failed summary is retried), the application dispatches a `meetings/processing` event that fetches the transcript, resolves speaker names, runs a GPT-4o summarizer via `@inngest/agent-kit`, and persists the summary to PostgreSQL.

## Table of Contents

- [Inngest Setup and Registration](#inngest-setup-and-registration)
- [Event Payload and Dispatch Paths](#event-payload-and-dispatch-paths)
- [Processing Workflow](#processing-workflow)
- [Failure Handling](#failure-handling)
- [Manual Retry Safeguards](#manual-retry-safeguards)
- [Local Development and Debugging](#local-development-and-debugging)
- [Simulating Events Locally](#simulating-events-locally)
- [Related Source Files](#related-source-files)

## Inngest Setup and Registration

1. **Shared Inngest client:** [`src/inngest/client.ts`](../src/inngest/client.ts) initializes and exports the shared client with the application ID `"integra-ai-2"`:

   ```ts
   export const inngest = new Inngest({ id: "integra-ai-2" });
   ```

2. **Next.js App Router endpoint:** [`src/app/api/inngest/route.ts`](../src/app/api/inngest/route.ts) exposes `/api/inngest` using `serve` from `inngest/next`. It exports `GET`, `POST`, and `PUT` handlers for function discovery, invocation, and sync:

   ```ts
   export const { GET, POST, PUT } = serve({
     client: inngest,
     functions: [meetingsProcessing],
   });
   ```

3. **Registered functions:** Currently, only [`meetingsProcessing`](../src/inngest/functions.ts) is registered in the `functions` array.

## Event Payload and Dispatch Paths

The background workflow is triggered by the `meetings/processing` event.

### Event Payload

`event.data` contains two string fields:

| Field | Type | Description |
|---|---|---|
| `meetingId` | `string` | ID of the target row in the `meetings` table ([`src/db/schema.ts`](../src/db/schema.ts)). |
| `transcriptUrl` | `string` | URL pointing to the Stream-hosted JSONL transcript. |

Example event payload:

```json
{
  "name": "meetings/processing",
  "data": {
    "meetingId": "meeting_example_id",
    "transcriptUrl": "https://example.com/path/to/transcript.jsonl"
  }
}
```

### Dispatch Paths

1. **Automatic dispatch from Stream webhook ([`src/app/api/webhook/route.ts`](../src/app/api/webhook/route.ts)):**
   - When `POST /api/webhook` receives a signature-verified `call.transcription_ready` event, it extracts `meetingId` from `event.call_cid` (`call_cid?.split(":")[1]?.trim()`) and `transcriptUrl` from `event.call_transcription?.url?.trim()`, returning HTTP `400` if either value is missing.
   - It updates `meetings.transcriptUrl` for that meeting (returning HTTP `404` if no matching meeting exists). The webhook does not fetch or validate the transcript URL before saving it.
   - It sends the `meetings/processing` event via `inngest.send` with `{ meetingId: updatedMeeting.id, transcriptUrl }`.
   - Note that the meeting's `status` transitions from `"active"` to `"processing"` earlier when `call.session_ended` is received; `call.transcription_ready` does not change `status`.
2. **Manual dispatch from `meetings.retrySummaryProcessing` ([`src/modules/meetings/server/procedures.ts`](../src/modules/meetings/server/procedures.ts)):**
   - When a user retries an eligible failed summary via the protected tRPC mutation `meetings.retrySummaryProcessing`, the server atomically moves the meeting back to `"processing"` and sends the same `meetings/processing` event with `{ meetingId: claimedMeeting.id, transcriptUrl: claimedMeeting.transcriptUrl }`.

## Processing Workflow

The [`meetingsProcessing`](../src/inngest/functions.ts) function is defined with `id: "meetings/processing"` and listens for `{ event: "meetings/processing" }`.

```mermaid
flowchart TD
    Trigger["Event: meetings/processing"] --> Fetch["1. step.run: fetch-transcript"]
    Fetch --> Parse["2. step.run: parse-transcript"]
    Parse --> Speakers["3. step.run: add-speakers"]
    Speakers --> Context["4. step.run: load-meeting-context"]
    Context --> Agent["5. createAgent and summarizer.run - GPT-4o outside step.run"]
    Agent --> Save["6. step.run: save-summary"]
    Save --> Done["Meeting updated if status is processing"]

    Fetch -. "Throws" .-> Fail["onFailure handler"]
    Parse -. "Throws" .-> Fail
    Speakers -. "Throws" .-> Fail
    Context -. "Throws" .-> Fail
    Agent -. "Throws" .-> Fail
    Save -. "Throws" .-> Fail
    Fail --> Cancelled["status = cancelled with failure summary if status is processing"]
```

### Step-by-Step Execution

1. **`fetch-transcript` (`step.run`):**
   - Fetches `event.data.transcriptUrl`.
   - Uses `fetchTranscriptText` with a 30 second timeout for the whole download and a 2 MiB limit (`MAX_TRANSCRIPT_BYTES`), which keeps each step's output below Inngest's 4 MiB limit.
   - Throws `Transcript fetch failed with status <status>` for a non-2xx response and `Transcript response was empty` for an empty file. These, timeouts, and network failures are retried by Inngest.
   - An oversized file throws `NonRetriableError`, so the run fails at once and `onFailure` marks the meeting as failed.
2. **`parse-transcript` (`step.run`):**
   - Parses the raw text with `parseTranscript` from `src/modules/meetings/server/fetch-transcript.ts`.
   - Each [`StreamTranscriptItem`](../src/modules/meetings/types.ts) includes `speaker_id`, `type`, `text`, `start_ts`, and `stop_ts`.
   - Throws `NonRetriableError` if any line is not a JSON object.
3. **`add-speakers` (`step.run`):**
   - Collects unique `speaker_id` values from the transcript entries.
   - Queries both the `user` and `agents` tables ([`src/db/schema.ts`](../src/db/schema.ts)) using `inArray(..., speakerIds)`.
   - Maps each transcript item to attach `user: { name: speaker.name }`, falling back to `user: { name: "Unknown" }` when no matching user or agent is found.
4. **`load-meeting-context` (`step.run`):**
   - Queries the `meetings` table for `{ name: meetings.name, agenda: meetings.agenda }` where `meetings.id === event.data.meetingId`.
   - Returns the meeting context object, or `null` if no row is found.
5. **Summarizer agent creation and `summarizer.run()` (not wrapped in `step.run`):**
   - Creates an `@inngest/agent-kit` agent named `"summarizer"` using `openai({ model: "gpt-4o", apiKey: process.env.OPENAI_API_KEY })`.
   - Builds the `system` prompt via [`buildMeetingAgentInstructions`](../src/modules/meetings/utils/build-meeting-agent-instructions.ts) with:
     - `summarizerInstructions` (requiring `### Overview` narrative and `### Notes` thematic bulleted sections with timestamp ranges),
     - `meetingContext?.name ?? ""`, and
     - `meetingContext?.agenda` (see [Meeting agendas and AI prompts](meeting-agenda-and-prompts.md) for how the helper quotes and labels untrusted meeting context).
   - Calls `await summarizer.run("Summarize the following transcript: " + JSON.stringify(transcriptWithSpeakers))` directly inside the function handler.
   - Because `summarizer.run()` is **not** wrapped in a named `step.run()`, Inngest does not checkpoint its output as its own memoized step; if the function retries before `save-summary` completes, `summarizer.run()` executes again.
6. **`save-summary` (`step.run`):**
   - Reads `(output[0] as TextMessage).content as string` from the agent result.
   - Conditionally updates `meetings` with `summary` and `status: "completed"`, guarded by:
     ```ts
     and(eq(meetings.id, event.data.meetingId), eq(meetings.status, "processing"))
     ```
   - If the meeting row does not exist or its status is not `"processing"`, the conditional update matches zero rows and leaves the database unchanged without throwing.

## Failure Handling

`meetingsProcessing` defines an `onFailure` handler in [`src/inngest/functions.ts`](../src/inngest/functions.ts) that runs when the function fails:

1. **Error logging:** Calls `console.error("Meeting summary generation failed", { meetingId, error })` with `event.data.event.data.meetingId` and the error message.
2. **Conditional meeting update:** Updates the `meetings` table only where:
   ```ts
   and(
     eq(meetings.id, event.data.event.data.meetingId),
     eq(meetings.status, "processing")
   )
   ```
3. **Status and summary update:** Sets `status` to `"cancelled"` and `summary` to `SUMMARY_FAILURE_MESSAGE`, whose exact string is:
   ```text
   Summary generation failed. Please retry.
   ```

Because the update checks `meetings.status === "processing"`, `onFailure` does not overwrite meetings in `"completed"`, `"upcoming"`, `"active"`, or already-`"cancelled"` states.

## Manual Retry Safeguards

The `meetings.retrySummaryProcessing` tRPC mutation in [`src/modules/meetings/server/procedures.ts`](../src/modules/meetings/server/procedures.ts) allows retrying failed summary generation—not arbitrary cancelled meetings. It enforces the following safeguards:

1. **Authenticated ownership:** Uses `protectedProcedure` and queries `meetings` where `id === input.id` and `userId === ctx.auth.user.id`. Returns `NOT_FOUND` (`"Meeting not found"`) if no owned meeting matches.
2. **Retry eligibility checks:**
   - Rejects `"completed"` meetings with `BAD_REQUEST` (`"This meeting is already completed"`).
   - Rejects `"processing"` meetings with `CONFLICT` (`"Summary processing is already in progress"`).
   - Requires **both** `meeting.summary === SUMMARY_FAILURE_MESSAGE` (`"Summary generation failed. Please retry."`) **and** a non-empty `meeting.transcriptUrl`; otherwise throws `BAD_REQUEST` (`"This meeting cannot be retried"`). Meetings cancelled via `meetings.cancel` do not carry `SUMMARY_FAILURE_MESSAGE` and cannot be retried.
3. **Atomic claim update:** Performs a conditional `UPDATE` setting `{ status: "processing", summary: null }` where `id`, `userId`, `status === "cancelled"`, and `summary === SUMMARY_FAILURE_MESSAGE` all match. If another request already claimed the row (no row returned), it throws `CONFLICT` (`"Summary processing is already in progress"`).
4. **Event dispatch:** Sends the same `meetings/processing` event with `{ meetingId: claimedMeeting.id, transcriptUrl: claimedMeeting.transcriptUrl }` and returns `{ status: "processing" }`.
5. **Dispatch failure recovery:** If `inngest.send` throws, a `catch` block runs a compensating update restoring `{ status: "cancelled", summary: SUMMARY_FAILURE_MESSAGE }` (guarded by `id` and `status === "processing"`), logs `"Failed to dispatch meeting summary retry"`, and throws `INTERNAL_SERVER_ERROR` (`"Unable to retry summary processing"`).

## Local Development and Debugging

### Required Environment Variables

Copy `env.example` to `.env.local` and configure development values:

| Variable | Why it is needed for this workflow |
|---|---|
| `DATABASE_URL` | Connects Drizzle ([`src/db/index.ts`](../src/db/index.ts)) to PostgreSQL/Neon for speaker lookups, meeting context, saving summaries, and `onFailure` updates. |
| `OPENAI_API_KEY` | Authenticates the `@inngest/agent-kit` `gpt-4o` summarizer call in [`src/inngest/functions.ts`](../src/inngest/functions.ts). |

> [!NOTE]
> `env.example` also includes `INNGEST_SIGNING_KEY` for deployed environments, which is not required when running the local Inngest Dev Server. Stream variables (`NEXT_PUBLIC_STREAM_VIDEO_API_KEY`, `STREAM_VIDEO_SECRET_KEY`) are only needed if triggering the workflow via `/api/webhook` rather than sending events directly in the Inngest Dev UI.

### Running Next.js and Inngest Together

Next.js and the Inngest Dev Server must run in **two separate terminals**:

1. **Terminal 1 — Next.js application:**
   ```bash
   npm run dev
   ```
   The app serves the Inngest endpoint at `http://localhost:3000/api/inngest`.

2. **Terminal 2 — Inngest Dev Server:**
   ```bash
   npx inngest-cli@latest dev
   ```
   The Inngest Dev UI is available at `http://localhost:8288` and automatically discovers functions registered at `http://localhost:3000/api/inngest`.

### Inspecting Runs and Errors

- Open `http://localhost:8288` in your browser.
- Confirm the `integra-ai-2` app and `meetings/processing` function appear in **Apps** / **Functions**.
- Open **Runs** to inspect individual executions:
  - View the incoming `event.data` payload.
  - Inspect inputs, outputs, and errors for each named step (`fetch-transcript`, `parse-transcript`, `add-speakers`, `load-meeting-context`, `save-summary`).
  - Inspect `onFailure` executions if a run fails.
- Check the Next.js terminal running `npm run dev` for server-side logs (including `console.error` output from `onFailure` or `retrySummaryProcessing`).

## Simulating Events Locally

> [!WARNING]
> Sending a `meetings/processing` event in the Inngest Dev UI executes the **real** workflow against your configured database and `OPENAI_API_KEY`, and can update meeting rows (`status` and `summary`). Always use development or test data—never production meeting IDs or production databases.

### Sending a Test Event from the Inngest Dev UI

1. Start both `npm run dev` and `npx inngest-cli@latest dev`, and verify `meetings/processing` is synced at `http://localhost:8288`.
2. In the Inngest Dev UI, open **Events** (or **Functions** -> `meetings/processing` -> **Invoke**) and send a `meetings/processing` event with a test payload:

   ```json
   {
     "name": "meetings/processing",
     "data": {
       "meetingId": "your-dev-meeting-id",
       "transcriptUrl": "https://your-reachable-test-host/transcript.jsonl"
     }
   }
   ```

3. Open **Runs** in `http://localhost:8288` to watch each step execute and inspect the final meeting row in your development database (for example, with `npm run db:studio`).

### Test Data Requirements

For the full workflow to complete and persist a summary:

- **Existing development meeting ID:** `meetingId` must match a row in `meetings` in your development database.
- **Compatible meeting status:** Both `save-summary` and `onFailure` filter by `status = "processing"`. If your test meeting is in `"upcoming"`, `"active"`, `"completed"`, or `"cancelled"`, the workflow will still run, but the final database update will match zero rows and leave the meeting record unchanged.
- **Reachable transcript URL:** `transcriptUrl` must be reachable over HTTP from the local Next.js server (`fetch`) and return a `2xx` status code.
- **Valid, non-empty JSONL response:** The response body must contain one or more newline-delimited JSON objects matching `StreamTranscriptItem`:
  ```jsonl
  {"speaker_id":"dev-user-id","type":"speech","text":"Let's review the sprint goals.","start_ts":1000,"stop_ts":4500}
  {"speaker_id":"dev-agent-id","type":"speech","text":"First item is updating the Inngest docs.","start_ts":5000,"stop_ts":8200}
  ```
- **Relevant database context:** Include matching `user` and `agents` rows for `speaker_id` values if you want resolved speaker names instead of `"Unknown"`, and ensure the meeting row has a `name` (and optional `agenda`) for `load-meeting-context`.

## Related Source Files

| File | Responsibility |
|---|---|
| [`src/inngest/client.ts`](../src/inngest/client.ts) | Creates and exports the shared Inngest client (`id: "integra-ai-2"`). |
| [`src/inngest/functions.ts`](../src/inngest/functions.ts) | Implements `meetingsProcessing`, `SUMMARY_FAILURE_MESSAGE`, step handlers, GPT-4o summarizer execution, and `onFailure`. |
| [`src/app/api/inngest/route.ts`](../src/app/api/inngest/route.ts) | Exposes `/api/inngest` (`GET`, `POST`, `PUT`) via `inngest/next` `serve`. |
| [`src/app/api/webhook/route.ts`](../src/app/api/webhook/route.ts) | Handles `call.transcription_ready`, saves `transcriptUrl`, and sends `meetings/processing`. |
| [`src/modules/meetings/server/procedures.ts`](../src/modules/meetings/server/procedures.ts) | Implements `meetings.retrySummaryProcessing` with ownership, eligibility, atomic claim, dispatch, and compensating recovery. |
| [`src/modules/meetings/utils/build-meeting-agent-instructions.ts`](../src/modules/meetings/utils/build-meeting-agent-instructions.ts) | Formats agent instructions with meeting name and untrusted agenda context. |
| [`src/modules/meetings/types.ts`](../src/modules/meetings/types.ts) | Defines `MeetingStatus` and `StreamTranscriptItem`. |
| [`src/db/schema.ts`](../src/db/schema.ts) | Defines the `meetingStatus` enum and `meetings`, `user`, and `agents` tables. |
| [`src/db/index.ts`](../src/db/index.ts) | Initializes the Drizzle Neon HTTP client using `DATABASE_URL`. |
