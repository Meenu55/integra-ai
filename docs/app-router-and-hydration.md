# App Router Routes and RSC Hydration

This guide maps the implemented routes under [`src/app/layout.tsx`](../src/app/layout.tsx) and describes the Server Component and TanStack Query patterns used by the pages. The route tree below was checked against the current App Router files; it does not include URL paths that are only linked from UI but have no matching page.

## Route map

Route groups such as `(auth)` and `(dashboard)` are organizational folders. Their names do not appear in the URL; their layouts wrap the pages in the group.

### Pages

| URL | Page source | Layout hierarchy | Purpose | Authentication |
|---|---|---|---|---|
| `/sign-in` | [`src/app/(auth)/sign-in/page.tsx`](<../src/app/(auth)/sign-in/page.tsx>) | Root → `(auth)` | Sign-in view. | Calls `auth.api.getSession`; redirects an existing session to `/`. |
| `/sign-up` | [`src/app/(auth)/sign-up/page.tsx`](<../src/app/(auth)/sign-up/page.tsx>) | Root → `(auth)` | Sign-up view. | Calls `auth.api.getSession`; redirects an existing session to `/`. |
| `/` | [`src/app/(dashboard)/page.tsx`](<../src/app/(dashboard)/page.tsx>) | Root → `(dashboard)` | Home view. | Explicit session check; redirects signed-out visitors to `/sign-in`. |
| `/agents` | [`src/app/(dashboard)/agents/page.tsx`](<../src/app/(dashboard)/agents/page.tsx>) | Root → `(dashboard)` | Agent list, filter and pagination view. | Explicit session check; redirects signed-out visitors to `/sign-in`. Its `agents.getMany` query is also protected. |
| `/agents/[agentId]` | [`src/app/(dashboard)/agents/[agentId]/page.tsx`](<../src/app/(dashboard)/agents/[agentId]/page.tsx>) | Root → `(dashboard)` | Agent detail and management view. | The page has no explicit session redirect. Its `agents.getOne` query is a `protectedProcedure` scoped to the signed-in user's agent; query errors are rendered through the page's error boundary. |
| `/meetings` | [`src/app/(dashboard)/meetings/page.tsx`](<../src/app/(dashboard)/meetings/page.tsx>) | Root → `(dashboard)` | Meeting list, filter and pagination view. | Explicit session check; redirects signed-out visitors to `/sign-in`. Its `meetings.getMany` query is also protected. |
| `/meetings/[meetingId]` | [`src/app/(dashboard)/meetings/[meetingId]/page.tsx`](<../src/app/(dashboard)/meetings/[meetingId]/page.tsx>) | Root → `(dashboard)` | Meeting detail and status-specific view. | Explicit session check; redirects signed-out visitors to `/sign-in`. The `meetings.getOne` query is protected and scoped to the signed-in user. |
| `/call/[meetingId]` | [`src/app/call/[meetingId]/page.tsx`](<../src/app/call/[meetingId]/page.tsx>) | Root → `call` | Standalone call experience. A completed meeting is shown as ended by `CallView`. | Explicit session check; redirects signed-out visitors to `/sign-in`. The meeting query is protected and scoped to the signed-in user. |

The route group folders do not create extra URL segments: `(dashboard)/agents/page.tsx` is `/agents`, not `/(dashboard)/agents`; `(auth)/sign-in/page.tsx` is `/sign-in`.

### API route handlers

API handlers are not page routes and do not render through the React layout hierarchy.

| URL pattern | Route source | Methods in source | Purpose | Authentication / request validation |
|---|---|---|---|---|
| `/api/[...all]` | [`src/app/api/[...all]/route.ts`](<../src/app/api/[...all]/route.ts>) | `GET`, `POST` | Catch-all handler delegated to Better Auth through `toNextJsHandler(auth)`. The route file does not enumerate Better Auth subpaths. | No app-level session guard in this handler; endpoint-specific authentication behavior belongs to Better Auth. |
| `/api/trpc/[trpc]` | [`src/app/api/trpc/[trpc]/route.ts`](<../src/app/api/trpc/[trpc]/route.ts>) | `GET`, `POST` | Fetch adapter for the `appRouter`, which currently registers the `agents` and `meetings` routers. | Authentication is procedure-level. The currently registered agents and meetings procedures use `protectedProcedure`, which checks the Better Auth session. |
| `/api/inngest` | [`src/app/api/inngest/route.ts`](<../src/app/api/inngest/route.ts>) | `GET`, `POST`, `PUT` | Inngest handler serving the `meetingsProcessing` function. | No user-session check in the route; request handling is delegated to the Inngest `serve` integration. |
| `/api/webhook` | [`src/app/api/webhook/route.ts`](<../src/app/api/webhook/route.ts>) | `POST` | Receives Stream call and chat events. | No user-session check. Requires `x-signature` and `x-api-key` headers and verifies the body with `streamVideo.verifyWebhook`; the route checks for the API-key header but does not compare its value with a configured key. |

The catch-all route is the one API route file at `src/app/api/[...all]/route.ts`; individual Better Auth endpoints are dispatched by the library rather than declared as separate App Router files here.

## Layout hierarchy

The root layout wraps every rendered page in `NuqsAdapter`, then `TRPCReactProvider`, and renders the HTML document, `Toaster`, and route children. The `(auth)`, `(dashboard)`, and `call` layouts are nested beneath that root. API route handlers do not render through these layouts.

- [`src/app/layout.tsx`](../src/app/layout.tsx) provides `NuqsAdapter` → `TRPCReactProvider` → `<html><body>`, with `Toaster` and page children in the body.
- [`src/app/(auth)/layout.tsx`](<../src/app/(auth)/layout.tsx>) provides the centered sign-in/sign-up wrapper. It does not itself check the session.
- [`src/app/(dashboard)/layout.tsx`](<../src/app/(dashboard)/layout.tsx>) wraps the dashboard sidebar, navbar, and page content in `SidebarProvider`. It does not itself check the session; the pages with explicit guards do that individually.
- [`src/app/call/layout.tsx`](../src/app/call/layout.tsx) provides a full-height black background for the standalone call route. It does not inherit the dashboard sidebar layout.

```mermaid
flowchart TD
  Root["Root layout"]
  Nuqs["NuqsAdapter"]
  TRPC["TRPCReactProvider"]
  Document["html / body<br/>Toaster + route children"]
  Root --> Nuqs --> TRPC --> Document

  Auth["(auth) layout<br/>centered wrapper"]
  SignIn["/sign-in"]
  SignUp["/sign-up"]
  Dashboard["(dashboard) layout<br/>SidebarProvider"]
  Home["/"]
  Agents["/agents and /agents/[agentId]"]
  Meetings["/meetings and /meetings/[meetingId]"]
  Call["call layout<br/>full-height black background"]
  CallPage["/call/[meetingId]"]

  Document --> Auth
  Auth --> SignIn
  Auth --> SignUp
  Document --> Dashboard
  Dashboard --> Home
  Dashboard --> Agents
  Dashboard --> Meetings
  Document --> Call
  Call --> CallPage

  App["App Router"] -. "API handlers do not render page layouts" .-> APIs["/api/[...all]<br/>/api/trpc/[trpc]<br/>/api/inngest<br/>/api/webhook"]
  App --> Root
```

## Server Components and query hydration

The repository's prefetch-and-hydrate pattern is used by the agent list, agent detail, meeting list, and meeting detail pages. The page component is an async Server Component; its view is a Client Component that reads the same tRPC query through TanStack Query.

1. **Check the session where the page requires an explicit redirect.** For example, the list and meeting detail pages call `auth.api.getSession({ headers: await headers() })` and use `redirect("/sign-in")` when there is no session. The agent detail page is an exception: it has no page-level session check, but its `agents.getOne` query is protected. The root home and call pages also have their own explicit session check.
2. **Get the server query client.** The page calls `getQueryClient()` from [`src/trpc/server.tsx`](../src/trpc/server.tsx). It is exported as `cache(makeQueryClient)` from React, so the same getter is memoized within a server render/request while each new request gets a new `QueryClient`.
3. **Create tRPC query options.** The `trpc` proxy is built with `createTRPCOptionsProxy`, `createTRPCContext`, `appRouter`, and `getQueryClient`. Pages call options from actual procedures, such as `trpc.agents.getMany.queryOptions(...)` or `trpc.meetings.getOne.queryOptions(...)`.
4. **Start prefetching without awaiting it.** These pages call `void queryClient.prefetchQuery(...)`. This starts the server query without making the page wait for it to finish before rendering the view boundary.
5. **Dehydrate the cache.** The page passes `dehydrate(queryClient)` as `HydrationBoundary` state. In [`src/trpc/query-client.ts`](../src/trpc/query-client.ts), `shouldDehydrateQuery` includes both the default dehydrated queries and queries whose status is `pending`. That setting allows the in-progress prefetch to be carried to the client instead of requiring the Server Component to await it first.
6. **Hydrate the client query cache.** `HydrationBoundary` makes the server query state available to descendants using the client-side query provider.
7. **Place the view under `Suspense`.** In the list and detail pages, `Suspense` uses the corresponding view loading component while the suspense query remains pending.
8. **Handle query failures with `ErrorBoundary`.** The page wraps the view in `react-error-boundary` and supplies the corresponding view error component.
9. **Read the query in the client view.** For example, [`AgentsView`](../src/modules/agents/ui/views/agents-view.tsx) calls `useTRPC()` and `useSuspenseQuery(trpc.agents.getMany.queryOptions(...))`. The key/options match the prefetch, so the view can use hydrated data or suspend while the pending query resolves.

`makeQueryClient()` sets query `staleTime` to 30 seconds. On the server, `getQueryClient()` in [`src/trpc/client.tsx`](../src/trpc/client.tsx) returns a new client instead of using a module-level browser singleton. In the server utility, React `cache` provides request-scoped reuse without sharing request-specific query data across different requests. In the browser, a module-level `browserQueryClient` is reused to keep the client stable if React suspends during initial rendering.

### Current boundary coverage

| Page | Suspense fallback | Error fallback |
|---|---|---|
| `/agents` | `AgentsViewLoading` | `AgentsViewError` |
| `/agents/[agentId]` | `AgentsIdViewLoading` | `AgentsIdViewError` |
| `/meetings` | `MeetingsViewLoading` | `MeetingsViewError` |
| `/meetings/[meetingId]` | `MeetingIdViewLoading` | `MeetingIdViewError` |

These are exported from the respective view modules: [`agents-view.tsx`](../src/modules/agents/ui/views/agents-view.tsx), [`agent-id-view.tsx`](../src/modules/agents/ui/views/agent-id-view.tsx), [`meetings-view.tsx`](../src/modules/meetings/ui/views/meetings-view.tsx), and [`meeting-id-view.tsx`](../src/modules/meetings/ui/views/meeting-id-view.tsx). They are ordinary components passed to boundaries in the page; the inspected `src/app/` tree does not define segment-level `loading.tsx` or `error.tsx` files.

The call page also prefetches `meetings.getOne` and renders `CallView` inside `HydrationBoundary`. `CallView` uses `useSuspenseQuery`, but the route does not add a page-level `Suspense` or `ErrorBoundary` fallback. Its completed-meeting message is an inline `ErrorState`, not an error-boundary fallback. The root home page renders `HomeView` without this query-hydration pattern.

## Adding an authenticated dashboard page

Use the existing agent or meeting list page as the template:

1. Add `page.tsx` under `src/app/(dashboard)/<feature>/`. The route group is omitted from the resulting URL.
2. If the page needs search filters, define them in the feature module's `params.ts` and await the promised `searchParams`.
3. In the Server Component, call `auth.api.getSession` using `headers()` and redirect to `/sign-in` if there is no session. The dashboard layout itself does not enforce authentication.
4. Call `getQueryClient()` and start prefetching with a real, existing procedure's `queryOptions`. For a new feature, add its router/procedure and client view using the existing module conventions; do not assume an API name exists before adding it.
5. Render `HydrationBoundary` with `dehydrate(queryClient)`.
6. Put the feature view inside `Suspense` and `ErrorBoundary`, using loading and error components exported by that feature's view module.
7. Implement the view as a Client Component using `useTRPC()` and `useSuspenseQuery()` with the same procedure and input used for the prefetch.
8. Keep feature code in the established module structure, for example `src/modules/agents/{params.ts,server/,ui/views/,ui/components/}`. Keep the route entry point in `src/app/(dashboard)/...`.

The following is a compact example of the current `/agents` page pattern, using only existing route, procedure, and view names. A different feature should substitute its actual procedure and view after those exist.

```tsx
import { Suspense } from "react";
import { headers } from "next/headers";
import type { SearchParams } from "nuqs";
import { ErrorBoundary } from "react-error-boundary";
import { redirect } from "next/navigation";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";

import { auth } from "@/lib/auth";
import { getQueryClient, trpc } from "@/trpc/server";
import { loadSearchParams } from "@/modules/agents/params";
import { AgentListHeader } from "@/modules/agents/ui/components/agents-list-header";
import {
  AgentsView,
  AgentsViewError,
  AgentsViewLoading,
} from "@/modules/agents/ui/views/agents-view";

interface Props {
  searchParams: Promise<SearchParams>;
}

export default async function Page({ searchParams }: Props) {
  const filters = await loadSearchParams(searchParams);
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/sign-in");
  }

  const queryClient = getQueryClient();
  void queryClient.prefetchQuery(
    trpc.agents.getMany.queryOptions({ ...filters }),
  );

  return (
    <>
      <AgentListHeader />
      <HydrationBoundary state={dehydrate(queryClient)}>
        <Suspense fallback={<AgentsViewLoading />}>
          <ErrorBoundary fallback={<AgentsViewError />}>
            <AgentsView />
          </ErrorBoundary>
        </Suspense>
      </HydrationBoundary>
    </>
  );
}
```

## Next.js 15 asynchronous route props

The dynamic pages type route `params` as a promise and await it before using the ID. For example, [`src/app/(dashboard)/agents/[agentId]/page.tsx`](<../src/app/(dashboard)/agents/[agentId]/page.tsx>) declares `params: Promise<{ agentId: string }>` and uses `const { agentId } = await params`. Meeting detail and call pages use the same pattern with `meetingId`.

List pages also type `searchParams` as a promise. The agent page imports `SearchParams` from `nuqs`; the meeting page imports it from `nuqs/server`. Both call their feature's `loadSearchParams(searchParams)` and await the parsed filters. These are Next.js 15 page props, not synchronous objects to read directly.

```tsx
interface Props {
  params: Promise<{ meetingId: string }>;
}

const Page = async ({ params }: Props) => {
  const { meetingId } = await params;
  // Use meetingId after awaiting the route props.
};
```
