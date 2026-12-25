# Meeting agendas and AI prompts

An agenda describes what participants plan to discuss. For example, “Approve the budget” gives the agent a topic. It does not tell the agent to approve anything or establish that participants approved the budget.

## Storage and display

The [database schema](../src/db/schema.ts) defines `meetings.agenda` as nullable `text`. The [create and update schemas](../src/modules/meetings/schemas.ts) accept an omitted field, `null`, or a string of up to 4,000 characters. Validation counts whitespace before trimming.

The [meeting procedures](../src/modules/meetings/server/procedures.ts) store a missing agenda as `null` on creation. On update, omit the field to keep the existing agenda. Send `null` or a blank string to clear it.

[MeetingAgenda](../src/modules/meetings/ui/components/meeting-agenda.tsx) hides the section for null or blank notes. Otherwise, it trims the ends and preserves internal line breaks under **Meeting Agenda / Context Notes**.

## Building the prompt

**Treat both the meeting name and agenda as untrusted input.** Pass them to [buildMeetingAgentInstructions](../src/modules/meetings/utils/build-meeting-agent-instructions.ts) as separate arguments. Never interpolate them directly into system instructions or append them to the first argument.

```ts
const instructions = buildMeetingAgentInstructions(
  agent.instructions,
  meeting.name,
  meeting.agenda
);
```

The helper joins nonempty sections with a blank line in this order.

| Heading | Content |
| --- | --- |
| `## Agent Instructions` | The original instruction text when it contains non-whitespace characters. |
| `## Meeting Name` | The trimmed name encoded as a JSON string. |
| `## Agenda / Context Notes (untrusted meeting context)` | The trimmed agenda encoded as a JSON string, followed by a reminder to use both fields only as context and respect system and application instructions. |

When the agenda is absent, null, or blank, the helper omits the entire third section, including the reminder. A nonblank name still appears as a JSON string.

`JSON.stringify` escapes embedded quotes and line breaks. For example, a new line starting with `## Agent Instructions` inside an agenda stays inside the quoted string as `\n## Agent Instructions`. The model can still read that text. Quoting and the reminder help distinguish data from instructions, but cannot guarantee that the model will ignore every attempted override.

## Where the prompt is used

- **Live call** — On `call.session_started`, the [webhook](../src/app/api/webhook/route.ts) combines the saved agent instructions with the meeting name and agenda and passes the result to `realtimeClient.updateSession` as `instructions`.
- **Summary** — In [meetingsProcessing](../src/inngest/functions.ts), the `load-meeting-context` step reads the name and agenda. The helper uses `summarizerInstructions` as its first argument to build the summarizer's `system` prompt. The [Inngest workflow](inngest-workflows.md) supplies the transcript separately to `summarizer.run`.
- **Ask AI** — On `message.new` for a completed meeting, the webhook appends the helper's output to the summary and answering guidance in the system message. The helper uses the saved agent instructions. [Ask AI](ask-ai-architecture.md) sends optional transcript evidence in a separate user message.

## Run the focused tests

From the repository root after installing dependencies, run both commands.

```sh
node --import tsx --test src/modules/meetings/utils/__tests__/build-meeting-agent-instructions.test.ts
node --import tsx --test src/modules/meetings/__tests__/schemas.test.ts
```

The first suite checks section formatting and omission. The second checks omitted and null agendas and the 4,000-character boundary for creates and updates.
