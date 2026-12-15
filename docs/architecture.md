# Project Architecture and Module Layout

This guide describes the architecture implemented in this repository. Where a
directory or pattern is a recommendation rather than an existing part of the
codebase, it is labelled as such.

## 1. Architecture overview

Integra.AI is a Next.js 15 application built with the App Router and TypeScript.
Route segments in `src/app` compose layouts and pages; feature behavior is
organized primarily under `src/modules`. React components call server
procedures through tRPC, while the same procedures can also be prefetched from
Server Components using the server-side tRPC proxy.

Server and browser code are separated by their imports and runtime boundaries:

- App Router pages and layouts can run on the server. They perform session
  checks, redirect unauthenticated users, and prefetch data where implemented.
- Interactive feature views and components use the `"use client"` directive.
  They access tRPC through the React provider and use TanStack React Query.
- Database access, Stream server clients, authentication configuration, and
  webhook/event handlers are server-side. The Stream clients are marked
  `server-only`.
- Shared TypeScript types are inferred from the tRPC router where practical;
  Zod schemas validate feature inputs.

The current implementation uses one Drizzle schema file and one PostgreSQL
database, a single tRPC application router, Better Auth for sessions, Stream
Video and Chat for communication, and Inngest for transcript-driven summary
processing.

## 2. High-level architecture

The arrows below show implemented calls and event directions. The browser
connects to Stream using the Stream browser SDKs; server procedures provide
tokens. Stream webhooks reach the Next.js webhook route. Transcript processing
is dispatched to Inngest, while Ask AI replies are handled in the webhook
route.

```mermaid
flowchart LR
  Browser["Browser / React UI"]
  App["Next.js 15 App Router"]
  Modules["Feature modules"]
  TRPCRoute["/api/trpc route"]
  Router["tRPC appRouter"]
  Procedures["Feature procedures"]
  AuthRoute["/api catch-all route"]
  Auth["Better Auth"]
  DBClient["Drizzle client"]
  Neon[("Neon PostgreSQL")]
  VideoServer["Stream Video server client"]
  Video["Stream Video"]
  ChatServer["Stream Chat server client"]
  Chat["Stream Chat"]
  Webhook["/api/webhook"]
  InngestRoute["/api/inngest"]
  Inngest["Inngest meetings/processing"]
  AgentKit["Inngest Agent Kit summarizer"]
  OpenAI["OpenAI"]

  Browser -->|renders| App
  App -->|route pages use| Modules
  Browser -->|tRPC HTTP requests| TRPCRoute
  TRPCRoute --> Router
  Router --> Procedures
  Procedures -->|protected procedure reads session| Auth
  App -->|session checks| Auth
  Browser -->|sign-in requests| AuthRoute
  AuthRoute --> Auth
  Procedures --> DBClient
  Auth -->|Drizzle adapter| DBClient
  DBClient --> Neon
  Procedures -->|create calls and generate tokens| VideoServer
  VideoServer --> Video
  Browser -->|Video React SDK call| Video
  Procedures -->|generate Chat token| ChatServer
  ChatServer --> Chat
  Browser -->|Stream Chat client| Chat
  Video -->|Video lifecycle webhooks| Webhook
  Chat -->|message.new webhook| Webhook
  Webhook -->|verify and operate on calls| VideoServer
  Webhook -->|connectOpenAi with agent instructions| VideoServer
  VideoServer -->|OpenAI Realtime integration| OpenAI
  Webhook -->|updates meeting records| DBClient
  Webhook -->|send meetings/processing event| Inngest
  InngestRoute -->|serves registered function| Inngest
  Inngest --> AgentKit
  AgentKit -->|gpt-4o summary request| OpenAI
  Webhook -->|Ask AI chat completion| OpenAI
  Inngest -->|save summary and status| DBClient
  Webhook -->|send Ask AI reply| ChatServer
```

In the live call path, the webhook handler calls Stream Video's
`connectOpenAi` integration and applies the saved agent instructions with
`updateSession`; it does not use the Inngest summarizer for live conversation.
The webhook also uses the OpenAI Chat Completions API for Ask AI messages in
completed meetings.

## 3. Project directory structure

The following tree highlights the current application structure. It omits
individual generated UI primitives where showing every file would obscure the
organization.

```text
src/
  app/
    layout.tsx
    (auth)/
      layout.tsx
      sign-in/page.tsx
      sign-up/page.tsx
    (dashboard)/
      layout.tsx
      page.tsx
      agents/page.tsx
      agents/[agentId]/page.tsx
      meetings/page.tsx
      meetings/[meetingId]/page.tsx
    call/
      layout.tsx
      [meetingId]/page.tsx
    api/
      [...all]/route.ts
      inngest/route.ts
      trpc/[trpc]/route.ts
      webhook/route.ts
  components/
    ui/                    # shared shadcn/Radix-style primitives
    data-table.tsx
    data-pagination.tsx
    empty-state.tsx
    error-state.tsx
    loading-state.tsx
    responsive-dialog.tsx
  db/
    index.ts
    schema.ts
  hooks/
    use-confirm.tsx
    use-mobile.ts
  inngest/
    client.ts
    functions.ts
  lib/
    auth.ts
    auth-client.ts
    stream-video.ts
    stream-chat.ts
    avatar.tsx
    filters.ts
    utils.ts
  modules/
    agents/
    auth/
    call/
    dashboard/
    home/
    meetings/
  trpc/
    client.tsx
    init.ts
    query-client.ts
    server.tsx
    routers/_app.ts
```

- `src/app` maps URL segments to layouts, pages, and HTTP API handlers.
  `(auth)` and `(dashboard)` are route groups; the call UI has its own layout.
  The API routes expose the Better Auth handler, tRPC, Inngest, and Stream
  webhooks.
- `src/components` contains reusable application components and the shared
  `ui` component library. Feature-specific UI belongs with its module.
- `src/db` initializes Drizzle and defines the Better Auth and application
  tables.
- `src/hooks` contains hooks shared across the application. Feature-specific
  hooks also exist under individual modules.
- `src/inngest` defines the Inngest client and registered meeting-processing
  function.
- `src/lib` contains shared integrations and helpers, including authentication,
  server-side Stream clients, avatar generation, filtering, and utilities.
- `src/modules` groups feature UI and server procedures.
- `src/trpc` initializes the tRPC context and procedures, server and browser
  clients, query client, and root router.

## 4. Feature module architecture

Modules are feature-oriented, but their contents are not all identical. The
current modules are `agents`, `auth`, `call`, `dashboard`, `home`, and
`meetings`. For example:

```text
src/modules/
  agents/
    constants/templates.ts
    hooks/use-agents-filter.ts
    params.ts
    schemas.ts
    server/procedures.ts
    types.ts
    ui/
      components/agent-form.tsx
      components/agents-search-filter.tsx
      views/agent-id-view.tsx
      views/agents-view.tsx
  auth/
    ui/views/sign-in-view.tsx
    ui/views/sign-up-view.tsx
  call/
    ui/components/call-connect.tsx
    ui/components/call-provider.tsx
    ui/views/call-view.tsx
  dashboard/
    ui/components/dashboard-navbar.tsx
    ui/components/dashboard-sidebar.tsx
  home/
    ui/views/home-view.tsx
  meetings/
    hooks/use-meetings-filter.ts
    hooks/__tests__/filters-pagination.test.ts
    params.ts
    schemas.ts
    server/procedures.ts
    types.ts
    ui/
      components/meeting-form.tsx
      components/transcript.tsx
      views/meeting-id-view.tsx
      views/meetings-view.tsx
    utils/copy-meeting-link.ts
    utils/__tests__/copy-meeting-link.test.ts
```

The layers used by these modules have the following roles:

- `ui/views` holds feature-level screens rendered by App Router pages; for
  example, `MeetingsView` renders the meetings list.
- `ui/components` holds smaller feature-owned components such as forms,
  dialogs, filters, and call/chat providers.
- `server/procedures.ts` defines a feature tRPC router. The existing
  `agentsRouter` and `meetingsRouter` use `protectedProcedure` for operations
  that require a signed-in user.
- `schemas` holds Zod input schemas. Agent and meeting create/update schemas
  are used by their procedures and forms.
- `types` contains feature types. Meeting output types are inferred from
  `AppRouter`; transcript items have an explicit type.
- `utils` contains feature-specific helpers. The meetings module has meeting
  link helpers and associated tests.
- `hooks` at the module root contains feature-specific hooks, currently the
  agents and meetings URL-filter hooks. There is no `ui/hooks` directory in
  the current modules.
- `params.ts` and `constants/` are also used by existing modules for
  URL-search parameter parsing and feature constants, respectively.

Not every module has a server router, schema, or every UI layer: for example,
`auth`, `call`, `dashboard`, and `home` currently provide UI, while agents and
meetings also expose tRPC procedures. Keep new code near its owning feature
when it is feature-specific; use `src/components`, `src/hooks`, or `src/lib`
only when the code is genuinely shared.

## 5. tRPC and React Query data flow

`src/trpc/init.ts` creates the tRPC procedure helpers and context. The root
router in `src/trpc/routers/_app.ts` registers `agentsRouter` and
`meetingsRouter`. `src/app/api/trpc/[trpc]/route.ts` adapts GET and POST
requests at `/api/trpc` to `fetchRequestHandler`, passing the root router and
context factory.

On the browser, `TRPCReactProvider` in `src/trpc/client.tsx` creates the
type-bound tRPC client with `httpBatchLink`, wraps it in
`QueryClientProvider`, and exposes `useTRPC`. `src/trpc/query-client.ts`
configures a 30-second query stale time and hydration behavior. Feature views
use TanStack React Query hooks with tRPC-generated `queryOptions` and
`mutationOptions`. After a successful mutation, forms invalidate affected
queries so that cached lists and details refresh.

Server Components can instead use `src/trpc/server.tsx`, which creates a
server-side tRPC options proxy over `appRouter`. For example,
`src/app/(dashboard)/meetings/page.tsx` checks the Better Auth session,
prefetches `meetings.getMany`, and dehydrates the query client. The
`MeetingsView` consumes the matching query through `useSuspenseQuery` and
`useTRPC`; React Query can use the hydrated data and fetch again when needed.

```mermaid
sequenceDiagram
  participant Page as Meetings App Router page
  participant Server as tRPC server proxy
  participant Router as appRouter / meetingsRouter
  participant Auth as Better Auth session
  participant DB as Drizzle / Neon
  participant Browser as MeetingsView
  participant Cache as React Query cache
  participant API as /api/trpc

  Page->>Auth: Read session from request headers
  Page->>Server: Prefetch meetings.getMany query options
  Server->>Router: Execute query using appRouter
  Router->>Auth: protectedProcedure checks session
  Router->>DB: Select current user's meetings
  DB-->>Router: Meeting rows and page counts
  Router-->>Server: Return query result
  Server-->>Page: Dehydrate query state
  Page-->>Browser: Render with HydrationBoundary
  Browser->>Cache: useSuspenseQuery(meetings.getMany)
  Cache-->>Browser: Read hydrated result or fetch if stale/missing
  Browser->>API: tRPC HTTP request when a fetch is needed
  API->>Router: Dispatch GET/POST procedure request
```

The client uses the `/api/trpc` endpoint for HTTP requests. Server-side
prefetching uses the server proxy rather than making an HTTP request to that
endpoint. In the current implementation, `createTRPCContext` returns a base
context containing a placeholder `userId`; protected operations do not rely on
that value. `protectedProcedure` independently loads the Better Auth session
and attaches it as `ctx.auth`, which is what feature procedures use for
ownership checks.

## 6. Database architecture

The application uses Drizzle ORM with its Neon HTTP driver. `src/db/index.ts`
initializes `db` from `DATABASE_URL` using `drizzle-orm/neon-http`.
`drizzle.config.ts` points the Drizzle Kit CLI at `src/db/schema.ts`, uses the
PostgreSQL dialect, and reads the database URL from the environment.

`src/db/schema.ts` defines:

- Better Auth tables: `user`, `session`, `account`, and `verification`.
- Application tables: `agents` and `meetings`.
- The `meeting_status` PostgreSQL enum, with `upcoming`, `active`,
  `completed`, `processing`, and `cancelled` values.
- Foreign keys from agents and meetings to users, and from meetings to agents;
  the configured delete behavior cascades.

The current schema is in a single file; it does not define a separate
application schema directory or Drizzle relation declarations. Meeting rows
store transcript and recording URLs and a generated summary; transcript
contents are retrieved from the URL rather than represented as a separate
transcript table.

A protected request follows this path: tRPC resolves the procedure, the
protected middleware loads the session and supplies `ctx.auth`, the procedure
uses Drizzle to query/update rows with the authenticated user ID, and the Neon
HTTP driver sends SQL to PostgreSQL. For example, `agents.getMany` filters by
`agents.userId`, applies optional search and pagination, and returns records
and a total count.

The repository provides `npm run db:push` and `npm run db:studio` scripts.
The README explains that CLI commands need `DATABASE_URL` available in the
shell when it is not loaded from the CLI's dotenv configuration.

## 7. Authentication architecture

`src/lib/auth.ts` configures Better Auth with its Drizzle PostgreSQL adapter,
using the tables exported from `src/db/schema.ts`. The configured sign-in
options are:

- Email and password (`emailAndPassword.enabled` is `true`).
- Google OAuth.
- GitHub OAuth.

The App Router catch-all handler at `src/app/api/[...all]/route.ts` adapts
Better Auth with `toNextJsHandler(auth)`. The browser auth client is created
in `src/lib/auth-client.ts`. Sign-in and sign-up views use it for email and
social-provider flows.

Server pages that need a session call `auth.api.getSession` with the incoming
request headers. Dashboard and call pages redirect unauthenticated users to
`/sign-in`; sign-in and sign-up pages redirect an already-authenticated user
to `/`.
For tRPC, `protectedProcedure` loads the session with `headers()` and rejects
missing sessions with `UNAUTHORIZED`. Procedures then use
`ctx.auth.user.id` for ownership filters and Stream identities.

The local OAuth callback URLs and environment variables are documented in the
[README setup guide](../README.md#optional-oauth-variables).

## 8. Background jobs and event processing

`src/inngest/client.ts` creates the Inngest client with ID `integra-ai-2`.
`src/app/api/inngest/route.ts` registers `meetingsProcessing` with Inngest's
Next.js `serve` handler and exports its GET, POST, and PUT handlers.

The event name is `meetings/processing`. It is sent by the Stream webhook
route after a `call.transcription_ready` event stores the transcript URL; the
protected `meetings.retrySummaryProcessing` procedure can also send it when a
failed summary is retried. The function in `src/inngest/functions.ts`:

1. Fetches the transcript URL and parses its JSONL entries.
2. Looks up user and agent names for transcript speakers.
3. Passes the speaker-labelled transcript to an `@inngest/agent-kit`
   `createAgent` summarizer using OpenAI `gpt-4o`.
4. Saves the response in `meetings.summary` and changes the meeting status to
   `completed`.

The function's failure handler logs the failure and updates a meeting still
in `processing` to `cancelled`, storing the retry message. The webhook records
the meeting's `processing` status when `call.session_ended` arrives; it does
not itself generate the summary.

## 9. Stream integrations and webhooks

The server-side Stream clients are initialized in `src/lib/stream-video.ts`
and `src/lib/stream-chat.ts`; both are marked `server-only`. The Video browser
SDK is used by the call module, while Stream Chat's browser SDK powers Ask AI
for completed meetings.

The protected meeting procedures generate Stream Video and Chat user tokens.
Meeting creation also creates the `"default"` Video call and upserts the
associated agent. `CallConnect` uses the Video token mutation as its
`tokenProvider`. The Chat UI requests `meetings.generateChatToken` when it
initializes its client. The server secrets remain in server-side code; the
browser receives the public Stream API keys.

Stream sends webhooks to `POST /api/webhook`, implemented in
`src/app/api/webhook/route.ts`. The route requires `x-signature` and
`x-api-key` headers, verifies the raw request body with
`streamVideo.verifyWebhook`, then parses and dispatches the event. The route
checks that the API-key header is present; it does not explicitly compare the
header value to an environment variable.

Implemented event branches are:

| Stream event | Current application behavior |
|---|---|
| `call.session_started` | Reads `call.custom.meetingId`, marks an eligible meeting active, loads its agent, connects through Stream Video's `connectOpenAi`, and applies the agent's instructions with `updateSession`. |
| `call.session_participant_left` | Ends the Stream Video call identified from `call_cid`. |
| `call.session_ended` | Marks an active meeting as processing and records its end time. |
| `call.transcription_ready` | Stores the transcript URL and sends `meetings/processing` to Inngest. |
| `call.recording_ready` | Stores the recording URL. |
| `message.new` | For messages in a completed meeting, builds context from the summary and optional transcript, requests an OpenAI `gpt-4o` chat completion, then posts the response as the agent in Stream Chat. |

The webhook guide has the complete local tunnel, Stream Dashboard, event
selection, and troubleshooting instructions:
[Stream Webhook & Local Tunneling Setup](../CONTRIBUTING.md#stream-webhook--local-tunneling-setup).
Additional SDK and client-provider details are in
[Stream Video and Chat Integration](stream-integration.md).

## 10. End-to-end data flows

### Meeting lifecycle

```mermaid
flowchart TD
  User["User"] --> MeetingUI["Meeting form / meeting UI"]
  MeetingUI -->|protected create mutation| Procedure["meetings.create"]
  Procedure -->|insert meeting| DB[("Neon via Drizzle")]
  Procedure -->|create default call and upsert agent| Video["Stream Video"]
  User -->|join call using generated token| Video
  Video -->|call.session_started| Webhook["POST /api/webhook"]
  Webhook -->|mark active; connect agent with saved instructions| Video
  Webhook -->|connectOpenAi| Realtime["OpenAI Realtime via Stream"]
  Video -->|call.session_ended| Webhook
  Webhook -->|set processing and endedAt| DB
  Video -->|call.transcription_ready with transcript URL| Webhook
  Webhook -->|save transcript URL| DB
  Webhook -->|meetings/processing event| Inngest["Inngest function"]
  Inngest -->|fetch transcript URL| Transcript["Stream-hosted JSONL transcript"]
  Transcript -->|JSONL entries| Inngest
  Inngest -->|look up speaker names| DB
  Inngest -->|summarize transcript| OpenAI["OpenAI gpt-4o"]
  OpenAI --> Inngest
  Inngest -->|save summary; set completed| DB
  Video -->|call.recording_ready| Webhook
  Webhook -->|save recording URL| DB
```

### Webhook lifecycle

```mermaid
flowchart TD
  Stream["Stream Video or Stream Chat"] -->|HTTP POST raw body and headers| Route["Next.js /api/webhook"]
  Route --> Headers{"x-signature and x-api-key present?"}
  Headers -->|No| Reject["Return HTTP 400"]
  Headers -->|Yes| Verify["streamVideo.verifyWebhook"]
  Verify --> Valid{"Signature valid?"}
  Valid -->|No| Reject401["Return HTTP 401"]
  Valid -->|Yes| Parse["Parse event JSON"]
  Parse --> VideoEvents["Video lifecycle event branches"]
  VideoEvents -->|meeting changes and URLs| DB[("Drizzle / Neon")]
  VideoEvents -->|transcription_ready| Send["inngest.send meetings/processing"]
  Send --> Job["Inngest summary function"]
  Parse -->|message.new for completed meeting| AskAI["Build summary / transcript context"]
  AskAI -->|chat completion| OpenAI["OpenAI"]
  OpenAI --> Reply["Send agent response"]
  Reply -->|Stream Chat server client| Chat["Stream Chat"]
```

The signature check is performed before JSON parsing and event dispatch. In
the `message.new` branch, the transcript is optional context; retrieval and
parsing failures do not prevent Ask AI from using the stored summary.

### AI processing

```mermaid
flowchart LR
  Video["Stream Video"] -->|transcription_ready event with URL| Handler["Webhook handler"]
  Handler -->|store transcript URL| DB[("Meetings row / Neon")]
  Handler -->|meetings/processing with URL| Inngest["Inngest function"]
  Inngest -->|fetch URL| TranscriptData["Stream-hosted JSONL transcript"]
  TranscriptData --> Context["Speaker-labelled transcript"]
  Inngest -->|look up speaker names| DB
  DB -->|user and agent speaker names| Context
  Context -->|summarize via Agent Kit| SummaryAgent["summarizer / gpt-4o"]
  SummaryAgent --> OpenAI["OpenAI"]
  OpenAI -->|summary output| SummaryAgent
  SummaryAgent -->|summary and completed status| DB
  DB -->|stored summary and transcript URL| AskAI["message.new webhook branch"]
  AskAI -->|optional bounded transcript evidence| AskContext["Meeting Q&A context"]
  AskAI -->|summary and recent chat history| AskContext
  AskContext -->|gpt-4o chat completion| OpenAI
  OpenAI -->|answer| AskAI
  AskAI -->|agent reply| Chat["Stream Chat"]
```

The AI paths are distinct: Inngest creates and stores a post-meeting summary;
the webhook route handles completed-meeting Ask AI replies; and the live agent
is connected through Stream Video's OpenAI Realtime integration when the call
starts.

## 11. Adding a new feature

The following is a recommended workflow for a new feature. It is not a
description of an existing `tasks` feature or existing files.

1. **Create or extend a module.** Put feature-owned UI, schemas, and server
   logic together under `src/modules/<feature>`. Existing modules vary; do not
   add empty layers just to match a template.
2. **Define validation schemas.** Use Zod in the module's `schemas.ts` for
   inputs shared by a form and procedure. Validate again at the server
   boundary.
3. **Add server procedures.** Use `protectedProcedure` for authenticated
   operations, and filter database access by `ctx.auth.user.id`.
4. **Register the router.** Import the module router into
   `src/trpc/routers/_app.ts` and add it to `appRouter`.
5. **Implement UI.** Place interactive components and screens under
   `ui/components` and `ui/views`; add `"use client"` where browser hooks or
   interactions require it.
6. **Connect through tRPC and React Query.** Use `useTRPC` with
   `queryOptions`/`mutationOptions`, and invalidate affected queries after
   successful mutations.
7. **Add database changes if needed.** Update `src/db/schema.ts` and follow
   the project's Drizzle workflow against a development database.
8. **Add tests.** Cover new behavior, including validation or edge cases.
   Existing focused tests use `node:test` and `node:assert` in `__tests__`
   folders; there is currently no test script in `package.json`.
9. **Update documentation.** Update the relevant setup, integration, or
   architecture guide when the feature changes how contributors work with
   the application.

Illustrative TypeScript only (the `tasks` names below are placeholders and are
not implemented in this repository):

```ts
// src/modules/<feature>/schemas.ts
import { z } from "zod";

export const taskCreateSchema = z.object({
  title: z.string().min(1),
});

// src/modules/<feature>/server/procedures.ts
export const tasksRouter = createTRPCRouter({
  create: protectedProcedure
    .input(taskCreateSchema)
    .mutation(async ({ ctx, input }) => {
      const [created] = await db
        .insert(tasks)
        .values({ ...input, userId: ctx.auth.user.id })
        .returning();
      return created;
    }),
});

// src/trpc/routers/_app.ts: add the new router to appRouter.
```

This example assumes a corresponding Drizzle table and imports, which must be
added if the feature persists data. It illustrates the existing router,
validation, and query-client conventions; it is not drop-in code.

For a client-side mutation, the existing convention is to obtain procedure
options from `useTRPC` and invalidate affected queries after success:

```tsx
"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { useTRPC } from "@/trpc/client";

function TaskCreateButton() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const createTask = useMutation(
    trpc.tasks.create.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries(
          trpc.tasks.getMany.queryOptions({})
        );
      },
    })
  );

  return (
    <Button onClick={() => createTask.mutate({ title: "Example" })}>
      Create task
    </Button>
  );
}
```

This client snippet assumes the illustrative router also defines `getMany`;
it is not an existing `tasks` procedure.

## 12. Architectural conventions

### Current patterns

- **Module ownership:** agents and meetings keep their procedures and feature
  UI in their respective modules. Shared UI lives in `src/components`.
- **Server/client boundary:** use server-only integrations on the server;
  interactive views import the browser tRPC context and React Query hooks.
- **Type safety:** `AppRouter` is exported from the root router, and feature
  result types can be inferred from it. Avoid duplicating server response
  shapes by hand when inference is available.
- **Naming:** module folders and source files use lowercase feature names and
  kebab-case filenames; exported React components use PascalCase. Current
  router exports follow names such as `agentsRouter` and `meetingsRouter`,
  while procedures use operation names such as `getMany`, `getOne`, `create`,
  `update`, and `remove`.
- **Validation:** current procedures validate inputs with Zod, either through
  module schemas or inline schemas.
- **Authorization and errors:** protected procedures throw `TRPCError` for
  missing or inaccessible records; ownership filters are included in queries.
  Client forms display mutation errors with toasts.
- **Reusable UI:** generic states, tables, dialogs, and UI primitives are in
  `src/components`; module-specific components remain with their feature.
- **Tests:** existing tests are placed under `__tests__` directories. Add
  focused tests for introduced behavior and agree on a runnable command when
  needed, since `package.json` currently defines no test script.

### Recommended when extending the codebase

- Keep feature-specific helpers in the feature module; promote code to shared
  directories only when multiple features use it.
- Put a feature hook under its module's `hooks` directory. There is no
  existing `ui/hooks` pattern to follow.
- Keep secrets and database access out of client components. Pass data through
  server components or protected procedures.
- Validate all untrusted procedure input, preserve TypeScript inference, and
  return explicit errors rather than success-shaped fallbacks.
- Update cache entries affected by mutations and preserve ownership checks on
  reads, writes, updates, and deletes.

These are conventions for future work, not claims that every current module
already follows an identical template.

## 13. Related documentation

- [Stream Video and Chat Integration](stream-integration.md) — current client
  providers, token generation, Stream server clients, and integration details.
- [Stream Webhook & Local Tunneling Setup](../CONTRIBUTING.md#stream-webhook--local-tunneling-setup)
  — local ngrok setup, configured events, and troubleshooting.
- [Meeting Event and Summary Processing Lifecycle](../CONTRIBUTING.md#meeting-event-and-summary-processing-lifecycle)
  — local event flow and workflow startup guidance.
- [Live AI Agent and OpenAI Realtime Architecture](../CONTRIBUTING.md#live-ai-agent-and-openai-realtime-architecture)
  — live-agent connection and instructions.
- [Component Library Guidelines](component-library.md) — shared component
  library usage.
- [Local development and OAuth setup](../README.md#development-flow) and
  [OAuth provider configuration](../README.md#optional-oauth-variables).
