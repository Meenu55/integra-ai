# Stream Video and Chat Integration

This guide describes the Stream Video and Stream Chat integration implemented in Integra.AI. It follows the current application code; it does not describe Stream features that the repository does not use.

## Overview

Integra.AI uses two Stream SDKs because the application has two different communication flows:

- **Stream Video** powers live meetings. It provides the call, participant and media infrastructure used while a user meets with an AI agent. The server also connects the agent to OpenAI Realtime when a call starts.
- **Stream Chat** powers **Ask AI**, a messaging experience shown for a completed meeting. It lets a user ask follow-up questions about that meeting; it is not the in-call video meeting chat.

The Video integration uses the Stream Node SDK on the server and the Stream Video React SDK in the browser. The Chat integration uses the Stream Chat server SDK on the server and `stream-chat-react` in the browser. Their API keys, server clients, token procedures and client providers are configured separately.

## Architecture

Both server clients are initialized in modules marked `server-only`. The Video client is created in [`src/lib/stream-video.ts`](../src/lib/stream-video.ts); the Chat client is created in [`src/lib/stream-chat.ts`](../src/lib/stream-chat.ts). Their secrets stay on the server. The corresponding public API keys are passed to browser SDK clients.

```mermaid
flowchart LR
  User[Signed-in user] --> Session[Better Auth session]
  Session --> CallProvider[CallProvider]
  CallProvider --> CallConnect[CallConnect]
  CallConnect -->|generateToken| VideoToken[meetings.generateToken]
  VideoToken --> VideoServer[StreamClient server client]
  VideoServer -->|upsert user and sign token| Video[Stream Video]
  CallConnect -->|Video SDK client| Video

  Session --> ChatProvider[ChatProvider]
  ChatProvider --> ChatUI[ChatUI]
  ChatUI -->|generateChatToken| ChatToken[meetings.generateChatToken]
  ChatToken --> ChatServer[StreamChat server client]
  ChatServer -->|upsert user and create token| Chat[Stream Chat]
  ChatUI -->|Chat SDK client and meeting channel| Chat

  Video -->|call events| Webhook[POST /api/webhook]
  Chat -->|message.new| Webhook
  Webhook --> Database[(Meeting, user and agent records)]
  Webhook --> OpenAI[OpenAI Realtime or Ask AI]
  Webhook --> Inngest[Inngest meeting processing]
```

The clients have separate responsibilities:

| Integration | Server responsibility | Browser responsibility |
|---|---|---|
| Video | Upsert Video users, generate user tokens, create calls and handle Video events. | Connect the signed-in user to a Video call and render the call UI. |
| Chat | Upsert Chat users, create Chat tokens and answer completed-meeting messages from the webhook. | Connect the signed-in user to the `messaging` channel for a completed meeting and render messages, input and threads. |

The shared identifier is the Integra user or agent ID. Each Stream product maintains its own user record; sharing an ID does not merge the Video and Chat user directories.

## Meeting creation and cleanup

`meetings.create` verifies agent ownership, generates a meeting ID and uses it
for both the default Stream call and its `custom.meetingId`. If call creation
fails, no database insert runs. The agent upsert must also succeed before the
meeting can appear in the list.

If the upsert or insert fails, including when the agent disappears during
setup, the mutation attempts to delete the new call and propagates the original
error. Cleanup is best effort. If deletion fails, the server logs the meeting ID
for reconciliation. The agent account may be shared and is never deleted here.

Run `npm run test:meeting-create` to exercise these paths with mocked services.

## Authentication and Token Generation

Both token mutations use `protectedProcedure` in [`src/trpc/init.ts`](../src/trpc/init.ts). It reads the Better Auth session and returns `UNAUTHORIZED` when no session exists. The procedures use `ctx.auth.user.id` as the Stream user ID.

For Video, [`CallView`](../src/modules/call/ui/views/call-view.tsx) first loads the meeting with `meetings.getOne`, which scopes the lookup to the authenticated user. `CallProvider` then passes the session user's ID, name and image to `CallConnect`. The token mutation itself accepts no meeting ID; its authorization is the signed-in session.

## Security & Least-Privilege Role Provisioning

Regular application users must be provisioned in Stream with the least-privilege `user` role, not `admin`. These users need participant and messaging access, not Stream administrative privileges. Granting admin access would unnecessarily expand what a compromised user identity could do.

The role policy value is `DEFAULT_STREAM_USER_ROLE = "user"`. In the current implementation, [`src/modules/meetings/server/stream-user.ts`](../src/modules/meetings/server/stream-user.ts) does not export a named constant; `withRegularStreamRole` enforces the `"user"` literal directly:

```ts
export function withRegularStreamRole<T extends { id: string }>(user: T) {
  return {
    ...user,
    role: "user" as const,
  };
}
```

The helper returns a new object, preserves the fields supplied by the caller, and sets `role` after spreading them. Thus, even if a caller supplies `role: "admin"`, the enforced `role: "user"` wins. The helper does not remove arbitrary extra fields; the provisioning call sites also construct narrow payloads from the authenticated user's ID and only the profile fields they need, rather than passing the full auth user object.

### Stream Video and Chat user provisioning

The protected `meetings.generateToken` mutation provisions the signed-in user in Stream Video with `streamVideo.upsertUsers`, then creates the Video token. Its payload contains the user's ID, name and image; if the profile image is missing, the server supplies an initials avatar. The helper is applied immediately before the upsert:

```ts
await streamVideo.upsertUsers([
  withRegularStreamRole({
    id: ctx.auth.user.id,
    name: ctx.auth.user.name,
    image:
      ctx.auth.user.image ??
      generateAvatarUri({ seed: ctx.auth.user.name, variant: "initials" }),
  }),
]);
```

The protected `meetings.generateChatToken` mutation creates a Chat token for the authenticated user's ID and provisions that user with `streamChat.upsertUser`. Its upsert payload contains only the ID, with the same enforced role:

```ts
const token = streamChat.createToken(ctx.auth.user.id);
await streamChat.upsertUser(
  withRegularStreamRole({ id: ctx.auth.user.id })
);
return token;
```

These are separate Stream product user records. The Video meeting-creation path also calls `streamVideo.upsertUsers` for its associated agent, and the Ask AI webhook path calls `streamChat.upsertUser` for the replying agent; those are separate server-controlled agent provisioning paths, not the regular-user token mutations.

The security tests in [`src/modules/meetings/server/__tests__/stream-user.test.ts`](../src/modules/meetings/server/__tests__/stream-user.test.ts) protect the regular-user role in both Video-shaped and Chat-shaped payloads, preservation of supplied fields, and resistance to a caller-supplied `admin` role. Run them with:

```bash
npx tsx --test src/modules/meetings/server/__tests__/stream-user.test.ts
```

### Video: `meetings.generateToken`

In [`src/modules/meetings/server/procedures.ts`](../src/modules/meetings/server/procedures.ts), `generateToken`:

1. Upserts the authenticated user into Stream Video with their Integra ID, name, image and enforced `user` role. If the auth profile has no image, it generates an initials avatar.
2. Sets `exp` to the current Unix time plus 3,600 seconds.
3. Calls `streamVideo.generateUserToken` for the authenticated user's ID and returns the token.

The procedure also passes `validity_in_seconds` using a value calculated as the current Unix time minus 60 seconds (`issuedAt`). That value is not a separate refresh interval. The explicit `exp` in this code is one hour in the future; consult the installed Stream SDK's token API before changing the additional option.

[`CallConnect`](../src/modules/call/ui/components/call-connect.tsx) supplies the mutation as the Video SDK's `tokenProvider`. The browser does not receive the Video secret.

### Chat: `meetings.generateChatToken`

The `generateChatToken` protected mutation in [`src/modules/meetings/server/procedures.ts`](../src/modules/meetings/server/procedures.ts):

1. Creates a Chat token for `ctx.auth.user.id` with `streamChat.createToken`.
2. Upserts that ID into Stream Chat with the enforced `user` role.
3. Returns the token.

No expiry argument is supplied to `createToken` here, so this repository does not set a Chat token lifetime explicitly. [`ChatUI`](../src/modules/meetings/ui/components/chat-ui.tsx) supplies a token-provider callback to `useCreateChatClient`; the callback requests a token from the protected mutation and throws on failure. The code does not implement a separate token refresh timer.

## Client Provider Lifecycle

### `CallProvider` and `CallConnect`

[`CallProvider`](../src/modules/call/ui/components/call-provider.tsx) receives `meetingId` and `meetingName` from the call view. It reads the Better Auth session, shows a loading screen while the session is pending or unavailable, and passes the user's ID, name and image to `CallConnect`. If the profile has no image, it uses `generateAvatarUri` with the `initials` variant.

[`CallConnect`](../src/modules/call/ui/components/call-connect.tsx):

1. Creates a `StreamVideoClient` with `NEXT_PUBLIC_STREAM_VIDEO_API_KEY`, the supplied user profile, and `meetings.generateToken` as its token provider.
2. Creates the `"default"` call using `meetingId`, and initially disables the camera and microphone.
3. Renders `StreamVideo` and `StreamCall` around the call UI.
4. On cleanup, leaves the call if it has not already been left, disconnects the user, and clears local client and call state. Cleanup failures are logged.

### `ChatProvider` and `ChatUI`

[`ChatProvider`](../src/modules/meetings/ui/components/chat-provider.tsx) receives the completed meeting's ID and name. It reads the Better Auth session and passes the user's ID, name and image to `ChatUI` (using an empty string when the session image is absent). It renders loading and retryable error states for session failures or a missing user.

[`ChatUI`](../src/modules/meetings/ui/components/chat-ui.tsx):

1. Creates the Chat client with `NEXT_PUBLIC_STREAM_CHAT_API_KEY`, the session profile and the `generateChatToken` provider.
2. Creates a `messaging` channel whose ID is the meeting ID and whose initial member is the current user.
3. Registers Stream connection-state listeners and browser `online`/`offline` listeners. It shows connecting, disconnected or reconnecting status in the UI.
4. Removes those listeners and clears its channel state on effect cleanup. On a token initialization error, its Retry action resets the error and retries client initialization.

The Chat provider is rendered for the Ask AI tab in the completed-meeting view; it is separate from the live Video call provider.

## User Synchronization

The Better Auth session supplies the user's Integra ID to both providers and to both protected token procedures. That stable ID is used as the Stream `user.id` in each product, which lets the browser's SDK identity match the server-generated token identity.

Upserts happen at specific integration points rather than through a global background sync:

- **Video user:** `generateToken` upserts the signed-in user, including name and image, with role `user`. When a meeting is created, the server also upserts its associated agent into Video with role `user`.
- **Chat user:** `generateChatToken` upserts the signed-in user's ID with role `user`. The Chat client receives the session name and image as `userData`. When the Ask AI webhook responds, it upserts the agent into Chat with a generated avatar and sends the reply using that agent identity.

[`generateAvatarUri`](../src/lib/avatar.tsx) uses DiceBear's `initials` or `botttsNeutral` avatar collection and returns a data URI. Human profiles use `initials` when no image is available in the Video provider and token upsert. Agent profiles use `botttsNeutral` when the agent is upserted for a Video meeting or posts an Ask AI reply. Chat's human `userData` uses an empty image string when the auth session has no image; it does not call the avatar helper in that provider.

## Webhook Integration

Stream sends HTTP `POST` requests to the Next.js route [`src/app/api/webhook/route.ts`](../src/app/api/webhook/route.ts), exposed as `/api/webhook`. The handler reads the raw request body and requires both `x-signature` and `x-api-key` headers. It verifies the signature with `streamVideo.verifyWebhook(body, signature)` before parsing or dispatching the event. Missing headers receive HTTP 400; an invalid signature receives HTTP 401. The route checks that `x-api-key` is present but does not explicitly compare its value with an environment variable.

The order is security-sensitive: the route first reads both headers and returns HTTP 400 if either is missing; only then does it read the raw body and verify that exact body with `streamVideo.verifyWebhook(body, signature)`. A failed verification returns HTTP 401. JSON parsing, event-type validation, deduplication and event processing occur only after signature verification succeeds. Do not bypass or move this check after parsing or processing: unverified requests must not be allowed to trigger database changes, Stream operations or other event effects. The API-key header is required for presence only; its value is not independently compared by this route.

The following are the event types with implemented dispatch branches:

| Event | Implemented behavior |
|---|---|
| `call.session_started` | Reads `call.custom.meetingId`, marks an eligible meeting active, loads its agent, connects the agent with `streamVideo.video.connectOpenAi`, and applies the saved instructions with `updateSession`. |
| `call.session_participant_left` | Derives the meeting ID from `call_cid` and ends the corresponding Video call. |
| `call.session_ended` | Reads the meeting ID from call custom data and changes an active meeting to `processing`, recording its end time. |
| `call.transcription_ready` | Stores the transcription URL and sends Inngest a `meetings/processing` event with the meeting ID and URL. |
| `call.recording_ready` | Stores the recording URL on the meeting. |
| `message.new` | For a completed meeting's Chat channel, uses the summary, optional transcript context and recent channel messages to generate an Ask AI reply; it posts the reply as the meeting's agent. |

For `message.new`, the route requires a user ID, channel ID and message text, and expects the channel ID to be the completed meeting ID. It does not answer messages sent by the agent itself. Transcript retrieval is best-effort; Ask AI can still use the meeting summary and recent messages when transcript context is unavailable. The route returns `{ "status": "ok" }` for events with no matching branch after signature verification; that does not mean additional events are implemented.

See the [Ask AI Post-Meeting Architecture](ask-ai-architecture.md) guide for the complete `message.new` lifecycle, transcript grounding limits, prompt construction, and prompt-injection defenses.

### Delivery deduplication and retries

Apply [0001_webhook_events.sql](../drizzle/0001_webhook_events.sql) before deploying the route.
After verification, the route uses [Stream's retry-stable X-Webhook-Id](https://getstream.io/docs/platform/webhooks/),
then a top-level `event_id` or `id`. Without an ID, it hashes the event type, call or
channel CID, creation timestamp and message ID when available. If the CID or
timestamp is missing, it hashes the parsed payload instead.

The `webhook_events` table stores only `event_id` (primary key) and `created_at`.
An atomic insert with `ON CONFLICT DO NOTHING RETURNING` admits one handler.
Concurrent and later duplicates receive HTTP 200 with `{"status":"duplicate"}`.
The handler stores separate claims for Chat user upserts, Ask AI replies,
summary dispatches and call termination. Each key uses the prefix `effect:`
followed by a JSON array of the delivery ID and action name. A rejected action
releases its own claim. Exceptions and non-2xx responses release the delivery
claim while preserving successful actions. A retry may repeat preparation
such as generating a reply, but skips an already successful send.
Failed agent setup also restores
the previous meeting state if that activation is still current.

A process crash can leave a claim behind. Check downstream activity before
manually removing a stale claim for replay. External actions cannot be rolled
back if a provider accepts a request but its response is lost. The route also
passes the delivery ID to Inngest to help deduplicate summary requests.

### Important signature configuration constraint

The route verifies **every** event with the Video server client, including `message.new`; it does not select a verifier based on the event type or call `streamChat` to verify Chat signatures. Consequently, a Chat webhook signed with a different app secret will fail this route's signature check. Configure credentials/webhooks so the signature is compatible with `STREAM_VIDEO_SECRET_KEY`, or update the application to support separate verification before using distinct Video and Chat webhook secrets. The current handler also only requires the `x-api-key` header to be present; it does not compare its value explicitly.

```mermaid
sequenceDiagram
  participant Stream as Stream Video or Chat
  participant Route as POST /api/webhook
  participant Verify as Stream Video signature verifier
  participant DB as Integra database
  participant AI as OpenAI or Inngest

  Stream->>Route: Event body + x-signature + x-api-key
  Route->>Route: Require both headers; read raw body
  Route->>Verify: verifyWebhook(body, signature)
  alt Signature invalid
    Verify-->>Route: false
    Route-->>Stream: 401 Invalid signature
  else Signature valid
    Verify-->>Route: true
    Route->>Route: Parse JSON and dispatch supported event
    Route->>DB: Update meeting or load meeting/agent
    Route->>AI: Connect live agent, generate Ask AI reply, or enqueue processing
    Route-->>Stream: 200 status ok
  end
```

The call lifecycle and transcript processing are also described in the contributor guide's [Meeting Event and Summary Processing Lifecycle](../CONTRIBUTING.md#meeting-event-and-summary-processing-lifecycle).

## Stream Dashboard Configuration

Use a development Stream app and development credentials. Dashboard labels can change; confirm the options in your Stream app and account before relying on them.

1. **Create or select a Stream app.** Enable the Video and Chat products required by your project. Copy the app's API key and secret into the matching local environment variables in the next section. If both products share one Stream app, use that app's credentials consistently. Keep server secrets out of browser-facing variables.
2. **Configure Video calls.** The server creates calls of type `default` in [`src/modules/meetings/server/procedures.ts`](../src/modules/meetings/server/procedures.ts). Make sure the app and that call type permit the call and media features used by the app.
3. **Enable transcription and recording for Video.** Each new call requests transcription in English with `mode: "auto-on"` and captions with `closed_caption_mode: "auto-on"`. It also requests recording with `mode: "auto-on"` and `quality: "1080p"`. Confirm those features are available and enabled for the Stream app/account; a call-level settings override cannot enable a feature unavailable to the app. Integra stores the URLs from `call.transcription_ready` and `call.recording_ready`. Transcription readiness also starts the Inngest summary workflow.
4. **Configure a webhook destination.** Point the Stream webhook destination at the publicly reachable HTTPS URL `https://<your-host>/api/webhook`. For local development, start the app with `npm run dev`, expose port 3000 with the project's `npm run dev:webhook` command, and configure the script in `package.json` with your own ngrok static domain. Use the same host in the dashboard destination.
5. **Subscribe only to the events the code handles.** The route has branches for `call.session_started`, `call.session_participant_left`, `call.session_ended`, `call.transcription_ready`, `call.recording_ready` and `message.new`. Subscribe to the call events needed for the Video lifecycle and `message.new` for Ask AI. Apply the signature constraint described above if Chat and Video have different secrets.
6. **Test delivery.** Use the dashboard's webhook delivery/test view, then make a short development call and complete a meeting. Confirm webhook requests reach the route, the meeting receives transcript/recording URLs as available, and Inngest is running when validating summary processing. Test Ask AI from the completed meeting's Chat tab.

Recording and transcription are requested by the current call creation code; they are not merely optional UI toggles. Other Stream dashboard capabilities or event types are not implied to be implemented just because Stream offers them.

## Environment Variables

The names below are copied exactly from the root [`env.example`](../env.example). Set local values in `.env.local`; never put real credentials in documentation or commit them. Only `NEXT_PUBLIC_*` values are intentionally exposed to browser code.

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection used for meeting, user and agent records. |
| `BETTER_AUTH_SECRET` | Better Auth signing secret. |
| `BETTER_AUTH_URL` | Base URL for the local or deployed application authentication setup. |
| `GITHUB_CLIENT_ID` | GitHub OAuth client ID. |
| `GITHUB_CLIENT_SECRET` | GitHub OAuth client secret. |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID. |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret. |
| `STREAM_API_KEY` | Generic Stream API key placeholder in the template; the current Stream clients use the Video- and Chat-specific API key variables below. |
| `STREAM_API_SECRET` | Generic Stream API secret placeholder in the template; the current Stream clients use the product-specific server secrets below. |
| `NEXT_PUBLIC_STREAM_VIDEO_API_KEY` | Public Video API key used by the browser Video SDK and server `StreamClient`. |
| `STREAM_VIDEO_SECRET_KEY` | Server-only Video secret used by the server client, token generation and webhook signature verification. |
| `NEXT_PUBLIC_STREAM_CHAT_API_KEY` | Public Chat API key used by the browser Chat SDK and server `StreamChat` client. |
| `STREAM_CHAT_SECRET_KEY` | Server-only Chat secret used by the server Chat client to create tokens and perform server operations. |
| `OPENAI_API_KEY` | Server-side key used by the live Realtime connection and Ask AI; meeting summary processing also requires OpenAI configuration. |
| `INNGEST_SIGNING_KEY` | Inngest signing configuration for the application integration. |
| `NEXT_PUBLIC_APP_URL` | Public application URL configuration. |

For the Stream clients specifically, the required pairs are `NEXT_PUBLIC_STREAM_VIDEO_API_KEY` with `STREAM_VIDEO_SECRET_KEY`, and `NEXT_PUBLIC_STREAM_CHAT_API_KEY` with `STREAM_CHAT_SECRET_KEY`. The generic `STREAM_API_KEY` and `STREAM_API_SECRET` are present in `env.example` but are not referenced by the current Stream client, token or provider source paths.

## Troubleshooting

| Symptom | Checks grounded in the implementation |
|---|---|
| Video or Chat reports an invalid API key | Check that the public API key belongs to the same Stream app as the matching server secret. Restart Next.js after editing `.env.local`; the public key is read by the browser bundle. Do not put a server secret in a `NEXT_PUBLIC_*` variable. |
| Token mutation returns unauthorized | Confirm the user is signed in and Better Auth can load a session. Both mutations use `protectedProcedure`; Video's meeting view also loads the meeting through an owner-scoped query. |
| Video token succeeds but call initialization fails | Confirm the Video API key is configured, the user ID matches the ID used by `generateToken`, and the `default` call type is available. `CallConnect` creates a call using the meeting ID and asks the token provider for credentials. |
| Chat remains on its loading state or offers Retry | Check the Chat public key, signed-in session and `generateChatToken` request. The token callback records its failure and rethrows; the Chat UI shows an initialization error and retry control. |
| Webhook receives HTTP 400 | Confirm the request includes both `x-signature` and `x-api-key`, and that its body is valid JSON. The handler requires both headers before parsing. |
| Webhook receives HTTP 401 | The signature did not verify with the Video secret used by `streamVideo.verifyWebhook`. Check that the sender and configured app secret match, especially for Chat `message.new` events. |
| Webhook never reaches a local app | Ensure Next.js is listening on port 3000, the ngrok tunnel is running, the dashboard URL uses the current HTTPS tunnel host plus `/api/webhook`, and the `dev:webhook` script uses the same host. |
| Call status or agent behavior does not update | Inspect Stream delivery logs and the route response. `call.session_started` requires `call.custom.meetingId`, an eligible meeting and an associated agent. `call.session_ended` only updates meetings currently marked `active`. |
| Transcript or summary is missing | Confirm transcription is available for the app and the call emitted `call.transcription_ready`. The handler stores the URL and sends `meetings/processing` to Inngest; summary processing therefore also requires the app's Inngest endpoint/worker and OpenAI configuration. |
| Recording is missing | Confirm recording is available and permitted for the app and that `call.recording_ready` reached the webhook. The handler stores `call_recording.url` on the meeting. |
| Ask AI does not answer | Confirm the meeting is completed, the Chat channel ID is the meeting ID, and a `message.new` event with user ID, channel ID and text reached the webhook. Check signature compatibility first; then check `OPENAI_API_KEY` and the application's server logs. |
| Users have different avatars across products | Video and Chat user records are upserted independently. Video falls back to DiceBear initials for a human with no profile image; Chat passes an empty image string for that case. Agent avatars use DiceBear `botttsNeutral` at the upsert/message paths described above. |

## Developer Setup Checklist

- [ ] Copy `env.example` to `.env.local` and add a development database and Better Auth configuration.
- [ ] Set `NEXT_PUBLIC_STREAM_VIDEO_API_KEY` and `STREAM_VIDEO_SECRET_KEY` from the intended Stream app.
- [ ] Set `NEXT_PUBLIC_STREAM_CHAT_API_KEY` and `STREAM_CHAT_SECRET_KEY` for Chat; keep the Chat webhook signature constraint in mind if its secret differs from Video's.
- [ ] Set `OPENAI_API_KEY` for live agent connections and Ask AI. Configure Inngest for the summary-processing path.
- [ ] Confirm Video call type `default` is available and the Stream app permits transcription and recording at the requested settings.
- [ ] Start the application with `npm run dev`.
- [ ] For local webhook testing, configure your ngrok host in the `dev:webhook` script and start it with `npm run dev:webhook`.
- [ ] Configure the Stream webhook destination as `https://<your-host>/api/webhook` and subscribe to the implemented events needed for your test.
- [ ] Start the Inngest development server when testing transcription-to-summary processing.
- [ ] Sign in, join a Video meeting, and verify call lifecycle, transcription and recording delivery.
- [ ] Open a completed meeting's Ask AI tab and verify that Chat connects and receives a reply.
- [ ] Keep `.env.local` private; never commit or paste secrets into logs, issues or documentation.
