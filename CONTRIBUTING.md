# Contributing to Integra.AI

First of all, thank you for your interest in contributing to **Integra.AI**! Contributions of all experience levels are welcome. This guide explains how to get started, choose work, make changes, and submit a pull request—especially for contributors participating in **SWOC (Social Winter of Code)**.

Integra.AI is an AI-powered video meeting platform. It combines real-time video and chat, AI agents, meeting summaries and transcripts, and event-driven workflows.

## Table of contents

- [Ways to contribute](#ways-to-contribute)
- [Before you start](#before-you-start)
- [Finding an issue](#finding-an-issue)
- [Set up the project](#set-up-the-project)
- [Project Architecture and Module Layout](#project-architecture-and-module-layout)
- [URL Filtering and Pagination](docs/filtering-and-pagination.md)
- [Stream Webhook & Local Tunneling Setup](#stream-webhook--local-tunneling-setup)
- [Meeting Event and Summary Processing Lifecycle](#meeting-event-and-summary-processing-lifecycle)
- [Inngest Background Event Processing and Summarizer Workflow](docs/inngest-workflows.md)
- [Agent templates, avatars, and meeting states](docs/agents-and-meeting-states.md)
- [URL Filtering and Pagination](docs/filtering-and-pagination.md) — URL query state, server prefetching, client synchronization, and list pagination.
- [Development guidelines](#development-guidelines)
- [Working on an issue](#working-on-an-issue)
- [Commit and pull request guidelines](#commit-and-pull-request-guidelines)
- [Testing your changes](#testing-your-changes)
- [SWOC contributor guidance](#swoc-contributor-guidance)
- [Getting help](#getting-help)

## Ways to contribute

You can contribute in several ways:

- Fix bugs and improve existing features.
- Improve the user interface, accessibility, and responsive behaviour.
- Work on AI-agent interactions, meeting summaries, transcripts, and search.
- Improve video-call and chat experiences built with Stream.
- Improve background workflows and integrations.
- Add or improve tests.
- Improve documentation, setup instructions, and examples.
- Review pull requests and report reproducible bugs.

Small, focused improvements are valuable. You do not need to make a large change to contribute.

## Before you start

Please:

1. Read this guide and the repository's [README](README.md).
2. Read and follow the [Code of Conduct](CODE_OF_CONDUCT.md).
3. Check the existing issues and pull requests to avoid duplicate work.
4. Ask questions in the relevant issue before starting work if the requirements are unclear.
5. Never publish API keys, credentials, tokens, database URLs, or other secrets.

If an issue is already assigned, actively being worked on, or has an open pull request, coordinate with the maintainers before starting a competing implementation.

## Finding an issue

1. Browse the [open issues](https://github.com/srnsksyp/integra-ai/issues).
2. Look for issues that match your skills and available time.
3. Read the full description, acceptance criteria, and discussion.
4. Read and follow the repository contribution guidelines.
5. Join the official community using the invitation posted on the issue.
6. Comment `/claim` and wait for the bot to assign the issue.
7. Begin work only after the issue is assigned to you. Only one contributor can claim each issue.

Use `/claim-status` on an issue to see its current assignee. If you need to release an issue assigned to you, comment `/unclaim`.

If you find a bug that has not been reported, first search existing issues. If it is new, open an issue with clear reproduction steps, expected behaviour, actual behaviour, and relevant screenshots or logs (after removing secrets and personal data).

Do not create duplicate issues or claim work that you are not prepared to complete.

## Set up the project

### Prerequisites

- Git
- Node.js and npm (use a version compatible with the project)
- A code editor such as VS Code
- The service credentials required for the feature you are working on

### 1. Fork and clone

Fork the repository on GitHub, then clone your fork:

```bash
git clone https://github.com/<your-github-username>/integra-ai.git
cd integra-ai
```

Add the original repository as `upstream`:

```bash
git remote add upstream https://github.com/srnsksyp/integra-ai.git
git remote -v
```

### 2. Install dependencies

The project README currently recommends the following command for React compatibility:

```bash
npm install --legacy-peer-deps
```

### 3. Configure environment variables

Create a local environment file from the tracked template:

**Windows PowerShell:**

```powershell
Copy-Item .\env.example .env.local
```

**macOS / Linux:**

```bash
cp env.example .env.local
```

Update the placeholders with your own development credentials. Configure only the service credentials required for the features you intend to use.

Keep `.env.local` private and never commit it. Variables prefixed with `NEXT_PUBLIC_` are exposed to the browser, so never place secrets in them.

If you run into setup, database, dependency, webhook, camera/microphone, OpenAI, or Inngest issues, see the [Troubleshooting & FAQ](docs/troubleshooting-faq.md).


Depending on the features you run, the application may require credentials for services such as:

- PostgreSQL / Neon (`DATABASE_URL`)
- Better Auth
- GitHub and Google OAuth
- Stream video and chat
- OpenAI
- Inngest

Use your own development credentials. Keep `.env.local` out of Git and never commit real credentials. Do not add placeholder secrets to source code. If a required variable or setup step is unclear, ask in the relevant issue.

### 4. Start the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Some integrations require additional local services or configuration. For example, the README documents `npm run dev:webhook` for webhook development and the Inngest development CLI:

```bash
npm run dev:webhook
npx inngest-cli@latest dev
```

See [Stream Webhook & Local Tunneling Setup](#stream-webhook--local-tunneling-setup) for ngrok and Stream webhook configuration. You do not need every external integration running to work on an unrelated UI or documentation issue.

### 5. Database commands

The README documents these Drizzle-related commands:

```bash
npm run db:push
npm run db:studio
```

Use database commands only when your assigned task requires them. Be careful to use a development database—not production data.

## Project Architecture and Module Layout

Read the [Project Architecture and Module Layout](docs/architecture.md) guide
when locating code, adding a feature module, or changing tRPC, authentication,
database, Stream, webhook, or Inngest behavior. It documents the current source
structure and end-to-end flows, and distinguishes implemented patterns from
recommended conventions for new work.

## Stream Webhook & Local Tunneling Setup

The application receives Stream webhooks with HTTP `POST` requests at `/api/webhook`. For local testing, Stream needs a publicly reachable HTTPS address that forwards to the Next.js server on port `3000`.

### Prerequisites

- A Stream account and development application with the Video and/or Chat product enabled for the events you want to test.
- The ngrok CLI installed and authenticated. Install it using [ngrok's official setup guide](https://ngrok.com/docs/getting-started/).
- A local `.env.local` created from [`env.example`](env.example), with the values for the paths you plan to exercise:

| Variable | Used for |
|---|---|
| `DATABASE_URL` | Looking up and updating meetings and agents. |
| `NEXT_PUBLIC_STREAM_VIDEO_API_KEY` | Initializing the server-side Stream Video client used by webhook verification and Video operations. |
| `STREAM_VIDEO_SECRET_KEY` | Initializing that client and verifying webhook signatures. |
| `OPENAI_API_KEY` | Connecting the live agent on `call.session_started` and generating Ask AI replies for `message.new`. |
| `NEXT_PUBLIC_STREAM_CHAT_API_KEY` | Initializing the Stream Chat client for `message.new` replies. |
| `STREAM_CHAT_SECRET_KEY` | Server-side Stream Chat operations for `message.new` replies. |

`message.new` requires the Chat and OpenAI values in addition to the database and Video values. Transcription summary processing also requires the local Inngest development server. Keep server secrets in `.env.local`; never put them in `NEXT_PUBLIC_*` variables or documentation.

`INNGEST_SIGNING_KEY` is also present in `env.example` for Inngest configuration; it is not used to verify Stream webhook signatures. Follow the local Inngest setup for the workflow you are testing.

Authenticate ngrok once with the authtoken from your ngrok account:

```bash
ngrok config add-authtoken <YOUR_NGROK_AUTHTOKEN>
```

Do not commit or share the authtoken.

### Starting the local tunnel

Start Next.js in one terminal:

```bash
npm run dev
```

In another terminal, run:

```bash
ngrok http 3000
```

Copy the `https://...` forwarding address shown by ngrok. It is the public base URL for your local application; use it as the host in the Stream endpoint below.

The repository's `npm run dev:webhook` script starts ngrok on port `3000` using the static domain configured in `package.json`. The script only starts the ngrok tunnel; it does not start the Next.js application. Before using it, replace the configured domain with a static domain assigned to your own ngrok account. Alternatively, run `ngrok http 3000` directly to obtain a forwarding URL for the current tunnel session.

### Stream Dashboard configuration

In the Stream Dashboard, open your development application and configure its webhook destination under the app's **Webhooks** settings. Set the endpoint to:

```text
https://<ngrok-domain>/api/webhook
```

Replace `<ngrok-domain>` with the HTTPS forwarding host from ngrok (without adding a second scheme). Select the events your test needs from the supported list below. The destination must use the same domain that currently forwards to port `3000`.

### Webhook events

The route is implemented in [`src/app/api/webhook/route.ts`](src/app/api/webhook/route.ts). It has branches for these six event names:

| Event | Application behavior |
|---|---|
| `call.session_started` | Reads `call.custom.meetingId`. If the meeting is eligible (not completed, active, cancelled, or processing), marks it active, records its start time, loads its agent, connects the agent to the Stream call through OpenAI Realtime, and applies the agent's saved instructions. |
| `call.session_participant_left` | Gets the meeting ID from `call_cid` and ends the corresponding Stream Video call. |
| `call.session_ended` | Reads `call.custom.meetingId`; if the meeting is active, changes it to processing and records its end time. |
| `call.recording_ready` | Stores `call_recording.url` as the meeting's recording URL. |
| `call.transcription_ready` | Stores `call_transcription.url` and sends Inngest a `meetings/processing` event to start transcript and summary processing. |
| `message.new` | For a completed meeting's Chat channel, uses the meeting summary, optional transcript context, and recent messages to generate and post an Ask AI reply as the meeting's agent. It does not reply to a message sent by the agent itself. |

All six events named in this guide are currently handled. Other event types have no dispatch branch: after passing the common signature check, they receive the route's `200` `{ "status": "ok" }` response but trigger no application behavior. A success response for an unrecognized event does not mean the event is supported.

### Webhook security and responses

- The route accepts `POST /api/webhook`; it reads the raw body and requires both `x-signature` and `x-api-key` headers.
- The route does not use Better Auth or require a signed-in user session; its webhook checks are the headers and signature described here.
- `x-signature` is checked with `streamVideo.verifyWebhook(body, signature)`. The `streamVideo` client is initialized in [`src/lib/stream-video.ts`](src/lib/stream-video.ts) with `NEXT_PUBLIC_STREAM_VIDEO_API_KEY` and the server-side `STREAM_VIDEO_SECRET_KEY`; the latter is the secret used by the SDK for webhook signature verification.
- The route checks only that `x-api-key` is present. It does **not** compare its value with an environment variable or otherwise validate it.
- If either header is missing, the route returns HTTP `400`. If signature verification fails, it returns HTTP `401` with `Invalid signature`—not HTTP `400`.
- JSON parsing failures and event-specific missing required fields also return HTTP `400`. Meeting or agent lookups that fail in the branches that perform them return HTTP `404`.
- The same Video verifier is used for every event, including `message.new`; the route does not use a separate Chat signature verifier. If Chat webhooks use a secret that produces a signature incompatible with `STREAM_VIDEO_SECRET_KEY`, this route rejects them with HTTP `401`.
- Do not bypass signature verification or process an event before it succeeds. For regular-user Stream role enforcement, provisioning fields and the focused security tests, see [Security & Least-Privilege Role Provisioning](docs/stream-integration.md#security--least-privilege-role-provisioning).

### ngrok free versus static domains

A regular free ngrok tunnel can use an ephemeral forwarding URL that changes when the tunnel is restarted. When it changes, update the Stream Dashboard webhook endpoint to the new HTTPS URL and `/api/webhook` path; the old URL no longer forwards to the current tunnel.

The `dev:webhook` script in `package.json` uses ngrok's `--url` option for a static domain. This repository supports that configuration, but the configured domain must be assigned to your ngrok account. Replace the script's domain with your own static domain; do not rely on a domain configured for another developer. With a static domain, the destination can remain unchanged while the tunnel is restarted.

### Troubleshooting

| Symptom / response | What to check |
|---|---|
| Invalid signature: HTTP `401` (the route does not return `400` for this case) | Confirm `x-signature` is present and the webhook is signed with the secret corresponding to `STREAM_VIDEO_SECRET_KEY`. For `message.new`, remember that the route also uses the Video verifier rather than a separate Chat verifier. |
| Missing headers: HTTP `400` | Confirm both `x-signature` and `x-api-key` are included. The route checks the API-key header's presence, not whether its value matches a configured key. |
| Meeting not found: HTTP `404` | For `call.session_started`, verify `call.custom.meetingId` identifies an eligible meeting. For transcription and Chat events, verify the extracted meeting/channel ID exists in the state those branches require. |
| ngrok connection failure | Make sure ngrok is installed and authenticated, Next.js is listening on port `3000`, and the tunnel command is still running. |
| Incorrect webhook URL | Use the current HTTPS forwarding host plus `/api/webhook`, and ensure the dashboard host matches the host in the running tunnel or the `dev:webhook` static-domain option. |
| Incorrect Stream secrets | Check that `NEXT_PUBLIC_STREAM_VIDEO_API_KEY` and `STREAM_VIDEO_SECRET_KEY` belong to the intended Stream app. A bad signature secret causes verification to fail with HTTP `401`; an `x-api-key` value mismatch is not independently checked by this route. |
| Events are not reaching the application | Check Stream's webhook delivery status/logs, the subscribed event name, the current ngrok forwarding URL, and that Next.js and ngrok are both running. Only the six listed event types have application behavior. |

## Meeting Event and Summary Processing Lifecycle

> For detailed documentation on the Inngest client setup, `meetings/processing` step workflow, `onFailure` handling, `retrySummaryProcessing` safeguards, and simulating events in the Inngest Dev UI, see [Inngest Background Event Processing and Summarizer Workflow](docs/inngest-workflows.md).

### A. Architecture overview

Stream sends call webhooks to the Next.js handler at `src/app/api/webhook/route.ts`. The handler verifies the webhook signature with the Stream Video SDK and updates the meeting record in the database. When Stream reports that a transcription is ready, the handler stores its URL and sends a `meetings/processing` event to Inngest. The Inngest endpoint at `src/app/api/inngest/route.ts` registers the `meetingsProcessing` function from `src/inngest/functions.ts`, which fetches the transcript, generates a summary, and saves it to the meeting record.

The transcript itself is fetched from Stream's transcript URL when needed; the application stores the URL in `meetings.transcriptUrl`. The generated summary is stored in `meetings.summary` (`src/db/schema.ts`).

### B. Event sequence

1. A user joins a live meeting. Stream sends `call.session_started`; the webhook changes an eligible upcoming meeting to `active` and records `startedAt`.
2. When the call ends, Stream sends `call.session_ended`. The webhook changes the meeting from `active` to `processing` and records `endedAt`. This marks the call as ended; it does **not** mean the transcript is ready.
3. Stream separately sends `call.transcription_ready` when transcription is ready. The webhook reads `call_transcription.url`, stores it in `meetings.transcriptUrl`, then sends Inngest the `meetings/processing` event with the meeting ID and transcript URL.
4. The `meetingsProcessing` function in `src/inngest/functions.ts` fetches the URL, parses its JSONL transcript, attaches known speaker names from the user and agent records (using “Unknown” when a speaker is not found), and asks the `gpt-4o` summarizer to generate the summary.
5. After summary generation, the function saves the result to `meetings.summary` and changes the meeting status to `completed`. Transcript display separately fetches and parses the saved transcript URL through `getTranscript` in `src/modules/meetings/server/procedures.ts`.

The webhook does not check that the transcription URL is usable before saving it and dispatching the event. If transcript retrieval, parsing, or summary generation fails, the function does not mark the meeting completed or set a separate failure status; it can remain `processing`. See `src/app/api/webhook/route.ts`, `src/inngest/functions.ts`, and `src/modules/meetings/server/procedures.ts` for these paths.

### C. Local development prerequisites

For the meeting-to-summary path, configure a local `.env.local` using placeholders from `env.example`:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Connects the application to its PostgreSQL database for meeting, user, and agent records. |
| `NEXT_PUBLIC_STREAM_VIDEO_API_KEY` | Stream Video API key used by the application. |
| `STREAM_VIDEO_SECRET_KEY` | Server-side Stream Video secret, including webhook signature verification. |
| `OPENAI_API_KEY` | Used by the meeting agent and the summary generator. |

Use your own development configuration; do not put production credentials or real secrets in documentation or source control. The local services for this workflow are the Next.js application, an ngrok tunnel for Stream webhooks, and the Inngest development server. To participate through the application, also configure any sign-in provider credentials required by your local auth setup.

`env.example` also includes `INNGEST_SIGNING_KEY` for Inngest signing. The local workflow uses the Inngest development server below; do not use a production signing key just to run it locally.

The available commands are:

```bash
npm run dev
npm run dev:webhook
npx inngest-cli@latest dev
```

`npm run dev:webhook` forwards port `3000` using the ngrok URL configured in the `dev:webhook` script in `package.json`. Configure your own ngrok URL there. The URL must match the host configured as the Stream webhook destination; use `https://<your-ngrok-host>/api/webhook` as the destination. Do not copy a URL from another developer's configuration.

### D. Startup order

1. Copy `env.example` to `.env.local` and fill in the development values needed for your database, Stream Video, and OpenAI setup.
2. Start the Next.js application with `npm run dev` (the webhook script forwards port `3000`).
3. Start the ngrok tunnel with `npm run dev:webhook`, after configuring its URL in the script as described above.
4. Configure or verify the Stream webhook destination is `https://<your-ngrok-host>/api/webhook` and uses the same ngrok host as the forwarding script.
5. Start the Inngest development server with `npx inngest-cli@latest dev` so it can connect to the application's `/api/inngest` endpoint.
6. Join and end a meeting, then allow Stream to deliver the separate transcription-ready event. Check the meeting for its transcript and, after processing completes, its summary.

### E. Troubleshooting

| Symptom | What to check | Relevant source/service |
|---|---|---|
| Meeting ends but status does not update | Confirm Stream delivered `call.session_ended`, the webhook request was accepted, and the meeting was `active` (only active meetings are changed to `processing`). | Stream webhook delivery; `src/app/api/webhook/route.ts` |
| Transcript-ready event arrives without a usable transcript URL | Check that `call_transcription.url` is present and usable. The webhook stores and forwards this value without validating it first. | Stream transcription event; `src/app/api/webhook/route.ts` |
| Transcript does not appear | Check `meetings.transcriptUrl` and whether the URL returns parseable JSONL. The transcript query returns an empty list when the URL is absent or its fetch/parse fails. | `src/db/schema.ts`; `getTranscript` in `src/modules/meetings/server/procedures.ts` |
| Inngest development server is not running | Start it with `npx inngest-cli@latest dev` and make sure the application is running. | Inngest development server; `src/app/api/inngest/route.ts` |
| Inngest event is not received | Verify the webhook accepted `call.transcription_ready`, saved the URL, and sent `meetings/processing`; check the Inngest development server and registered function. | `src/app/api/webhook/route.ts`; `src/app/api/inngest/route.ts`; Inngest development server |
| Summary processing fails | Check transcript fetching and JSONL parsing, database access for speakers, and OpenAI configuration; inspect the `meetingsProcessing` run and application output. | `src/inngest/functions.ts`; Inngest development server; Next.js terminal |
| Meeting remains in processing state | Confirm `call.transcription_ready` arrived and the `meetingsProcessing` function reached its `save-summary` step. There is no separate failure-status update in the current flow. | `src/app/api/webhook/route.ts`; `src/inngest/functions.ts`; meeting record |
| Local webhook URL is incorrect | Ensure the URL configured in `dev:webhook` is the same ngrok host as the Stream webhook destination, with `/api/webhook` appended to the destination. | `package.json`; ngrok configuration; Stream webhook configuration |
| Stream credentials or webhook configuration are invalid | Check the local Stream API key and server secret, the configured webhook destination, and that requests include the required signature and API-key headers. The handler verifies the signature with the Stream SDK. | `env.example`; `src/lib/stream-video.ts`; `src/app/api/webhook/route.ts`; Stream configuration |

## Live AI Agent and OpenAI Realtime Architecture

This section documents the live voice-agent path currently implemented in `src/app/api/webhook/route.ts`. It describes the repository's actual integration rather than a separate browser-to-OpenAI implementation.

### Architecture overview

The application uses Stream Video for the meeting and its agent-participant integration with OpenAI Realtime. The Next.js webhook handles the server-side setup:

```text
User joins a Stream Video meeting
             |
             v
Stream Video sends call.session_started
             |
             v
POST /api/webhook
  - verifies the signed webhook
  - resolves the meeting and its configured agent
  - creates the Stream call reference
             |
             v
streamVideo.video.connectOpenAi(...)
  - supplies the server-side OpenAI API key
  - identifies the agent with agentUserId
             |
             v
realtimeClient.updateSession(...)
  - combines saved agent instructions with the meeting name and optional agenda
             |
             v
The AI agent participates in the Stream call
```

The Stream Video call is the meeting context. The Stream Node SDK's `connectOpenAi` integration establishes the Realtime agent connection for that call. Do not confuse this server-side integration with a browser connecting directly to OpenAI using a secret API key.

### Session startup: from webhook to Realtime

The implementation is in `src/app/api/webhook/route.ts`:

1. **Receive and verify the event.** The webhook reads the request body and the `x-signature` and `x-api-key` headers. It verifies the signature using `streamVideo.verifyWebhook(body, signature)`. Missing headers are rejected with HTTP 400; an invalid signature is rejected with HTTP 401.
2. **Resolve the meeting.** For `call.session_started`, the handler reads `event.call.custom.meetingId`. If the custom meeting ID is missing, it returns HTTP 400. It then looks up the meeting while excluding meetings in completed, active, cancelled, or processing states. If no eligible meeting is found, it returns HTTP 404.
3. **Mark the meeting active.** The handler updates the meeting status to `active` and records `startedAt`.
4. **Resolve the configured agent.** It looks up the agent referenced by the meeting's `agentId`. If the agent does not exist, the handler returns HTTP 404.
5. **Create the Stream call reference.** The handler uses `streamVideo.video.call("default", meetingId)`.
6. **Connect the Realtime agent.** It calls `streamVideo.video.connectOpenAi` with the call, the server-side `OPENAI_API_KEY`, and `existingAgent.id` as `agentUserId`.
7. **Bind the agent instructions.** The webhook passes the result of `buildMeetingAgentInstructions(existingAgent.instructions, existingMeeting.name, existingMeeting.agenda)` to `realtimeClient.updateSession` as `instructions`.

The `agentUserId` is the configured agent's ID used as the agent participant identity in the Stream integration. It is not the meeting ID or the human caller's ID. The meeting ID identifies the call; the agent ID identifies the agent participant.

### Agent role and instruction binding

An agent's saved `instructions` define the role and behavior supplied to its Realtime session. For example, instructions can describe the agent's purpose, conversational style, responsibilities, and boundaries.

The server keeps the agent's role separate from user-supplied meeting context. See [Meeting agendas and AI prompts](docs/meeting-agenda-and-prompts.md) before changing how the webhook builds instructions.

The current handler does not explicitly validate that the instruction string is non-empty before calling `updateSession`. A missing agent produces HTTP 404, but empty or malformed instructions are not handled by a dedicated validation branch in this code. If stricter behavior is required, validate the agent configuration before starting the Realtime connection.

### Media and event responsibilities

The responsibilities are split across the application and Stream:

- **Stream Video** provides the meeting and call-participant infrastructure.
- **The Stream Node SDK integration** connects the OpenAI Realtime agent to the specified call.
- **OpenAI Realtime** provides the live AI conversation capability configured for that agent session.
- **The webhook** performs server-side setup and handles the Stream call lifecycle events implemented by the application.

The current `connectOpenAi` call does not explicitly set a Realtime model, voice, audio codec, turn-detection mode, or latency setting. Do not assume that this repository pins a particular value for those options based on this handler alone; consult the installed Stream integration version and its documentation before changing or documenting defaults.

The handler also does not register explicit Realtime event listeners or custom per-turn logging in this code path. Avoid assuming that application-level event logging or custom audio processing is implemented here.

### Related meeting lifecycle events

The live agent startup is part of a larger meeting lifecycle:

- `call.session_started`: marks an eligible meeting active, resolves its agent, and starts the Realtime connection.
- `call.session_participant_left`: the current handler derives the meeting ID from the call CID and invokes `call.end()`. This implementation ends the call when this event is received; do not interpret it as a custom AI-only participant cleanup handler.
- `call.session_ended`: changes an active meeting to processing and records its end time. This does not itself mean that a transcript is ready.
- `call.transcription_ready`: stores the transcript URL and sends the `meetings/processing` event to Inngest. The separate post-meeting workflow processes the transcript and summary.
- `call.recording_ready`: stores the recording URL.

For the post-call processing sequence, see [Meeting Event and Summary Processing Lifecycle](#meeting-event-and-summary-processing-lifecycle).

### API key security and environment configuration

The OpenAI key must remain server-side:

- `OPENAI_API_KEY`: secret used by the webhook when connecting the Realtime agent. Never rename it with a `NEXT_PUBLIC_` prefix or expose it to browser code.
- `STREAM_VIDEO_SECRET_KEY`: Stream server secret used by the server-side Stream client.
- `NEXT_PUBLIC_STREAM_VIDEO_API_KEY`: public Stream API key; the `NEXT_PUBLIC_` prefix makes it available to browser code.

The Stream client is created in `src/lib/stream-video.ts`, which imports `server-only`. Keep server secrets in the local environment file, do not commit that file, and do not print secret values when debugging.

### Model, voice, latency, and usage costs

This repository's webhook does not explicitly select a Realtime model or voice in its `connectOpenAi` or `updateSession` calls. Check the installed `@stream-io/openai-realtime-api` version and current provider documentation before relying on a model, voice, or audio configuration default.

Realtime usage can incur input-audio, output-audio, and text token charges, depending on the selected model and API configuration. Longer calls, repeated speech, large instruction prompts, and lengthy spoken answers can increase usage. Pricing and model availability can change; consult the [OpenAI API pricing page](https://openai.com/api/pricing/) before estimating costs.

To keep development usage low:

- Use short test calls and end them as soon as the behavior is verified.
- Keep test instructions concise.
- Avoid repeatedly triggering live sessions just to test unrelated UI changes.
- Validate webhook parsing and meeting lookup separately where possible.
- Use mocks for automated tests of the webhook and connection setup rather than making paid Realtime calls for every test run.

### Local testing and debugging

1. Configure your own Stream development credentials and OpenAI API key in `.env.local`. Never commit this file.
2. Start the application with `npm run dev`.
3. Expose the local webhook using the repository's `npm run dev:webhook` command. Configure the ngrok static domain expected by the script in `package.json`.
4. Configure the Stream development project's webhook endpoint to point to the exposed `/api/webhook` route and subscribe to the lifecycle events required by the application.
5. Create or select a meeting with a valid associated agent and non-empty instructions.
6. Join the meeting and inspect the application server output and Stream webhook delivery logs.

When startup fails, check the following without exposing credentials:

- The webhook request reached the expected endpoint and passed signature verification.
- The event contains `call.custom.meetingId`.
- The meeting exists and is in a state accepted by the handler.
- The meeting references an existing agent.
- The agent has usable instructions.
- The server environment contains a valid OpenAI key and Stream credentials, and the OpenAI account has available quota.
- The installed Stream SDK and Realtime integration versions are compatible.

### Current limitations and recovery considerations

The current webhook does not implement a dedicated error-recovery path around `connectOpenAi`, explicit Realtime disconnect listeners, or application-managed WebSocket reconnection. Do not assume that a failed connection or mid-call disconnect is automatically recovered by this application. Inspect server and provider logs, verify credentials and quota, and reproduce with a short development call before implementing a recovery strategy.

The handler updates the meeting to active before it looks up the agent and establishes the Realtime connection. A missing agent or a connection failure can therefore occur after the meeting status has already changed. Any future reliability improvement should consider how to handle that state transition and how to prevent duplicate session setup.

For implementation details, see:

- `src/app/api/webhook/route.ts` ? webhook verification, meeting lookup, agent connection, and lifecycle handling.
- `src/lib/stream-video.ts` ? server-side Stream Video client.
- `package.json` ? installed Stream and OpenAI SDK versions.
- [Stream AI voice assistant tutorial](https://getstream.io/video/sdk/react/tutorial/ai-voice-assistant/)
- [OpenAI Realtime documentation](https://developers.openai.com/api/docs/guides/realtime)

## Development guidelines

Please keep contributions consistent with the existing codebase.

- **Follow existing patterns:** inspect nearby components, modules, hooks, and utilities before introducing a new abstraction.
- **Keep changes focused:** avoid unrelated refactoring, formatting churn, or redesigns outside the issue's scope.
- **Use TypeScript carefully:** provide meaningful types and avoid `any` unless there is a clear reason.
- **Build reusable UI:** prefer existing components and design conventions over duplicate implementations. See the [Component Library and Design System](docs/component-library.md) guide for component APIs and styling conventions.
- **Consider accessibility:** use semantic elements, keyboard support, visible focus states, and accessible labels.
- **Check responsive layouts:** verify that UI changes work on narrow and wide screens.
- **Handle errors and loading states:** do not leave users with silent failures or confusing empty screens.
- **Protect user data:** do not log secrets, tokens, private meeting content, or unnecessary personal information.
- **Respect service boundaries:** do not bypass authentication, authorization, or existing validation.
- **Document meaningful changes:** update relevant documentation when setup, behaviour, or configuration changes.

Do not add a new dependency unless it is needed. Explain why it is necessary in the pull request.

## Working on an issue

Before starting, make sure the issue is assigned to you through the `/claim` process above. Pull requests must reference the issue you claimed, and all linked issues must be claimed by the pull request author.

Create a descriptive branch from the latest `main` branch:

```bash
git fetch upstream
git switch main
git pull upstream main
git switch -c type/short-description
```

Suggested branch prefixes:

- `feat/` — a new feature
- `fix/` — a bug fix
- `docs/` — documentation
- `test/` — tests
- `refactor/` — code restructuring without intended behaviour changes
- `chore/` — maintenance

Examples:

```bash
git switch -c docs/contribution-guidelines
git switch -c fix/meeting-summary-error
git switch -c feat/transcript-search-filter
```

Work only on the issue you are addressing. If you discover a related problem, mention it in the issue or pull request rather than silently expanding the scope.

Before claiming an issue or opening a PR, read the [GitHub Actions and Contributor Workflows guide](docs/ci-and-contributor-workflows.md) for the `/claim` process, issue-linking syntax, automatic labels and assignment checks, and CI behaviour.

## Commit and pull request guidelines

### Commits

Use clear, descriptive commit messages. Conventional Commit-style messages are encouraged:

```text
docs: add contributor guidelines
fix: handle empty meeting transcripts
feat: add transcript search filters
test: cover meeting summary rendering
```

Keep commits logically grouped. Do not include generated files, local environment files, credentials, or unrelated changes.

### Push your branch

```bash
git add <files-you-changed>
git commit -m "docs: add contributor guidelines"
git push -u origin <your-branch-name>
```

### Open a pull request

Open a pull request from your fork/branch into the repository's `main` branch:

[Create a pull request](https://github.com/srnsksyp/integra-ai/compare)

A good pull request should:

- Use a concise, descriptive title.
- Link the issue it addresses (for example, `Closes #12`).
- Explain **what** changed and **why**.
- Describe the implementation at a useful level of detail.
- List the checks you ran and their results.
- Include screenshots or a short recording for visible UI changes.
- Mention any configuration, migration, or environment-variable changes.
- Clearly disclose anything not tested or still incomplete.

Suggested pull request description:

```markdown
## Summary
- Describe the changes made.

## Related issue
Closes #<issue-number>

## Changes
- List the important implementation details.

## Testing
- [ ] Relevant checks completed
- [ ] Tested locally
- [ ] No secrets or local environment files included

## Screenshots / recordings
Add screenshots or recordings for UI changes.
```

Do not mark an issue as complete or claim tests passed unless you have verified them. Respond to review comments respectfully and make requested changes in the same branch where appropriate.

## Testing your changes

Run the checks relevant to your contribution before opening or updating a pull request.

See the [Testing Guide](docs/testing-guide.md) for the unit test setup (`node:test`, `node:assert`, and `tsx`), the commands to run the tests, file naming conventions, and how to test code that uses browser APIs or external services.

At minimum, inspect the available scripts:

```bash
npm run
```

Then run the applicable project checks, such as:

```bash
npm run lint
npm run build
```

If tests are available for the area you changed, run the relevant test command as well. Do not assume a test script exists—check `package.json` first.

For UI changes, manually verify the affected flow in the browser, including loading, empty, error, and responsive states where applicable. For integrations, explain which external services were configured and which paths could not be tested.

If a check fails, determine whether your change caused it. Include relevant failure details in the pull request rather than hiding or deleting failing tests.

## SWOC contributor guidance

We welcome contributors taking part in Social Winter of Code.

To make your SWOC contribution reviewable and useful:

1. Explore the project and read the issue carefully before selecting work.
2. Comment on the issue and wait for maintainer confirmation/assignment.
3. Work on the agreed scope; ask before making major changes to the requirements.
4. Keep your branch and pull request focused on one issue.
5. Follow the repository's coding, testing, and documentation conventions.
6. Submit work that you understand and can explain during review.
7. Be responsive to maintainer feedback and update your pull request when needed.
8. Follow the official SWOC rules and timelines published by the programme. Programme-specific scoring, eligibility, and acceptance decisions are determined by SWOC—not by this repository.

**Important:** A pull request is not automatically accepted or counted as a completed SWOC contribution when it is opened. It must meet the project's requirements and pass maintainer review. Do not submit copied work, spam pull requests, make unrelated changes to increase contribution size, or open low-quality automated submissions.

AI coding tools may be used as assistance, but contributors remain responsible for understanding, testing, documenting, and being able to explain every change they submit. Never submit generated code that you have not reviewed.

## Getting help

- Open an issue for a reproducible bug or a project improvement.
- Use the discussion on the relevant issue to clarify implementation details.
- For contribution or review questions, contact the maintainers through the repository's GitHub channels.
- For sensitive conduct concerns, follow the private reporting guidance in [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md); do not post private or personal information in a public issue.

Thank you for helping make Integra.AI better!


---

## Contribution quality standards

Integra.AI is built and maintained by volunteers. We value quality over quantity. Labels, levels and points recognise real work. They are never the goal, and a merged PR is not guaranteed by opening one.

### What counts as a meaningful contribution

- It fixes a real, reproducible problem, adds a requested feature, improves documentation accurately, or adds useful tests.
- It is linked to a real issue and stays within that issue's scope.
- The code builds, you have tested it, and the PR description honestly says how.
- You understand every line you submit and can explain it during review.

### What we do not accept

- PRs that only change whitespace, line endings, blank lines or formatting, or that reformat unrelated code.
- PRs whose changes do not match their title or description.
- PRs or issues opened mainly to collect points, including issues created without a real problem so that you can claim them.
- Several PRs opened within minutes of each other without testing, or duplicate and overlapping PRs for the same issue.
- Unverified claims, such as saying that tests or the build pass when you have not run them.
- Leftover merge markers, pasted branch names, duplicated imports, or generated code you cannot explain.
- Any attempt to manipulate labels, levels, assignments, CI checks or the review process, or to sabotage the repository.

### Issues

- Search existing issues first, and describe a real problem with steps to reproduce it.
- Claim one issue at a time with `/claim` and wait for automatic assignment before starting.
- Maintainers may close issues that are duplicates, have no real problem behind them, or were opened to farm points.

### Pull request checklist

- The PR is linked to its issue and changes only what the issue needs.
- You ran `npm run lint` and `npm run build`. If `main` already has known failures, say which ones are not yours.
- The description explains what changed and how you tested it, with screenshots for UI changes.
- You reply to review comments and update the PR when asked.

### Review and consequences

- Maintainers may request changes, ask you to split a PR, change or remove labels and levels, or decline an assignment.
- PRs with no meaningful change, or that break these standards, may be closed without merging, together with any issue opened only for them.
- Repeated or deliberate violations may lead to being unassigned, being blocked from the repository, and being reported to the programme organisers.
- Levels are set by maintainers and are final once a PR is merged.

These standards also apply to AI-assisted work. See the [Code of Conduct](CODE_OF_CONDUCT.md) for the behaviour we expect from everyone.
