# Agent templates, avatars, and meeting states

## Meeting status lifecycle

The [TypeScript enum](../src/modules/meetings/types.ts) and the [PostgreSQL enum](../src/db/schema.ts) share five values. The database defaults new meetings to `upcoming`. [MeetingIdView](../src/modules/meetings/ui/views/meeting-id-view.tsx) reads the persisted status from `meetings.getOne` and selects the corresponding component.

| TypeScript member | Database value | Component in `MeetingIdView` |
| --- | --- | --- |
| `MeetingStatus.Upcoming` | `upcoming` | [`UpcomingState`](../src/modules/meetings/ui/components/upcoming-state.tsx) |
| `MeetingStatus.Active` | `active` | [`ActiveState`](../src/modules/meetings/ui/components/active-state.tsx) |
| `MeetingStatus.Processing` | `processing` | [`ProcessingState`](../src/modules/meetings/ui/components/processing-state.tsx) |
| `MeetingStatus.Completed` | `completed` | [`CompletedState`](../src/modules/meetings/ui/components/completed-state.tsx) |
| `MeetingStatus.Cancelled` | `cancelled` | [`CancelledState`](../src/modules/meetings/ui/components/cancelled-state.tsx) |

```mermaid
stateDiagram-v2
    [*] --> upcoming : meetings.create
    upcoming --> active : call.session_started
    upcoming --> cancelled : meetings.cancel
    active --> processing : call.session_ended
    processing --> completed : Inngest saves summary
    processing --> cancelled : Summary job fails or retry dispatch fails
    cancelled --> processing : Eligible summary retry
```

| Transition | Where it happens |
| --- | --- |
| Creation → `upcoming` | The [`meetings.create` mutation](../src/modules/meetings/server/procedures.ts) inserts a meeting using the database default. |
| `upcoming` → `active` | The [Stream webhook](../src/app/api/webhook/route.ts) looks up an upcoming meeting on `call.session_started`, stores `startedAt`, and connects the configured agent. |
| `upcoming` → `cancelled` | The [`meetings.cancel` mutation](../src/modules/meetings/server/procedures.ts) requires the owner and guards the write on the meeting still being upcoming. |
| `active` → `processing` | The Stream webhook stores `endedAt` on `call.session_ended`. The update requires an active meeting. |
| `processing` → `completed` | [`meetingsProcessing`](../src/inngest/functions.ts) saves the generated summary. The update requires a processing meeting. |
| `processing` → `cancelled` | The Inngest failure handler stores `SUMMARY_FAILURE_MESSAGE` on a processing meeting. The retry mutation also restores that failure state if it cannot dispatch the retry. |
| `cancelled` → `processing` | [`meetings.retrySummaryProcessing`](../src/modules/meetings/server/procedures.ts) requires the owner, a transcript URL, and the summary failure marker. It atomically claims the cancelled row, clears the marker, and sends `meetings/processing`. An ordinary cancellation does not meet these conditions. |

`call.transcription_ready` saves the transcript URL and sends `meetings/processing`. `call.recording_ready` saves the recording URL. Neither event writes a new status. The detail view currently renders `CancelledState` for summary failures as well as ordinary cancellations. The retry mutation exists on the server, but `MeetingIdView` does not wire a retry action to that state.

## Agent template library

[`AGENT_TEMPLATES`](../src/modules/agents/constants/templates.ts) supplies the persona cards in the create mode of [`AgentForm`](../src/modules/agents/ui/components/agent-form.tsx). Each entry implements `AgentTemplate`.

| Field | Type | Purpose |
| --- | --- | --- |
| `id` | `string` | Unique, stable slug used to select the template and key its card. |
| `title` | `string` | Name shown on the card. |
| `category` | `string` | Persona category stored in the template metadata. |
| `description` | `string` | Short description of the persona's job. |
| `defaultName` | `string` | Initial value copied into the editable agent name. |
| `instructions` | `string` | Prompt copied into the editable instructions and sent to the live agent when the call starts. |
| `icon` | `LucideIcon` | Icon component imported from `lucide-react`. |

To add a persona, import its icon and append an entry with a unique slug, a concise description, and instructions that define the role and how it should handle a live conversation. To refine a persona, edit its entry and keep the existing slug. Select the card in the create form to check that it fills the name and instructions and that both remain editable.

Applying a template sets and validates the name and instructions. The voice keeps its current selection. Saving persists the resulting agent fields, so template edits affect future selections and leave previously saved agents as they were.

## Deterministic DiceBear avatars

Both avatar helpers pass a string seed to `createAvatar` from `@dicebear/core` and use styles from `@dicebear/collection`. They generate SVG data URIs locally. The same seed, variant, options, and DiceBear version produce the same image. Call sites commonly seed with a display name, so a rename can change the avatar.

| Helper | Use |
| --- | --- |
| [`generateAvatarUri({ seed, variant })`](../src/lib/avatar.tsx) | Returns the URI as a string. Use it for Stream upsert `image` fields and any other consumer that needs a URL string. |
| [`<GeneratedAvatar seed={...} variant={...} />`](../src/components/generated-avatar.tsx) | Renders the React avatar with an optional `className` and an uppercase first-character fallback. |

Use `botttsNeutral` for agent avatars and `initials` for user avatars. Both helpers set `fontWeight: 500` and `fontSize: 42` for `initials`. Keep style options aligned across the two helpers so a profile has the same generated image in the UI and in Stream.
