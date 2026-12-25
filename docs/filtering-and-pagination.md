# URL Filtering and Pagination

This guide explains how the meetings and agents list pages keep filters and pagination in sync with the URL, how those parameters are used for server-side tRPC prefetching and client-side queries, and how to add another URL-synced filter.

The examples below reflect the implementation in the repository. When changing a filter, update the server parser and client hook together so the server prefetch and browser query continue to use the same input shape.

## At a glance

- `NuqsAdapter` is installed once in the root App Router layout.
- Each list module defines its server-side parsers in `params.ts` and exports `loadSearchParams`.
- The Server Component awaits `loadSearchParams(searchParams)` and prefetches the matching tRPC query.
- The Client Component reads the same query through `useSuspenseQuery`; its filter hook uses `useQueryStates` from nuqs to synchronize state with the URL.
- Shared update helpers reset the page when selected filters change.
- `DataPagination` displays a clamped page and corrects out-of-range page state.

## Root nuqs setup

[`src/app/layout.tsx`](../src/app/layout.tsx) imports `NuqsAdapter` from `nuqs/adapters/next` and wraps the application tree with it. This makes nuqs query-state hooks available throughout the Next.js App Router application.

Keep this adapter at the root. Do not add a second adapter inside an individual list page.

The project currently depends on `nuqs ^2.4.3` (see [`package.json`](../package.json)).

## URL parameters and defaults

The meetings and agents lists have separate parameter sets.

| URL key | Meetings | Agents | Parser / default |
|---|---|---|---|
| `search` | Yes | Yes | `parseAsString`, default `""`; default value is cleared from the URL. |
| `page` | Yes | Yes | `parseAsInteger`, default `DEFAULT_PAGE` (1); default value is cleared from the URL. |
| `status` | Yes | No | `parseAsStringEnum(Object.values(MeetingStatus))`; nullable when absent/invalid. |
| `agentId` | Yes | No | `parseAsString`, default `""`; default value is cleared from the URL. |
| `from` | Yes | No | `parseAsString`, default `""`; default value is cleared from the URL. |
| `to` | Yes | No | `parseAsString`, default `""`; default value is cleared from the URL. |

Meeting status values come from `MeetingStatus` in [`src/modules/meetings/types.ts`](../src/modules/meetings/types.ts): `upcoming`, `active`, `completed`, `processing`, and `cancelled`.

The shared constants in [`src/constants.ts`](../src/constants.ts) are:

| Constant | Current value | Meaning |
|---|---:|---|
| `DEFAULT_PAGE` | 1 | Initial page used by both list filters. |
| `DEFAULT_PAGE_SIZE` | 10 | Default page size constant. |
| `MIN_PAGE_SIZE` | 1 | Minimum page-size constant. |
| `MAX_PAGE_SIZE` | 100 | Maximum page-size constant. |

These four values are exported constants. The current nuqs parsers explicitly use `DEFAULT_PAGE`; the other page-size constants are not applied by the filter parsers or `DataPagination` component. Do not assume that `MIN_PAGE_SIZE` and `MAX_PAGE_SIZE` are enforced by this URL-state layer. Check the relevant tRPC procedure/database query before changing page-size behavior.

Both `from` and `to` are currently parsed as strings. The URL parser does not validate or convert them to JavaScript `Date` values. `isReversedDateRange(from, to)` in `src/lib/filters.ts` checks that `from` is not later than `to`: the meetings page skips the query and shows an inline message for a reversed range, and `meetings.getMany` rejects it with `BAD_REQUEST`. Equal dates and open-ended ranges are valid.

## Server-side parsing and prefetch

The meetings and agents modules each define a parser map and a loader:

- [`src/modules/meetings/params.ts`](../src/modules/meetings/params.ts) exports `filtersSearchParams` and `loadSearchParams`.
- [`src/modules/agents/params.ts`](../src/modules/agents/params.ts) exports its own `filtersSearchParams` and `loadSearchParams`.

Each map uses nuqs server parsers and `createLoader`. The names are intentionally module-scoped: import the loader from the feature module whose page is being rendered.

### Meetings page

[`src/app/(dashboard)/meetings/page.tsx`](<../src/app/(dashboard)/meetings/page.tsx>) receives `searchParams: Promise<SearchParams>`, awaits `loadSearchParams(searchParams)`, checks the current session, and builds the tRPC query options:

```ts
const filters = await loadSearchParams(searchParams);

const queryClient = getQueryClient();
void queryClient.prefetchQuery(
  trpc.meetings.getMany.queryOptions({ ...filters })
);
```

The page then dehydrates the query client into a `HydrationBoundary` and renders `MeetingsView` beneath `Suspense` and an `ErrorBoundary`.

### Agents page

[`src/app/(dashboard)/agents/page.tsx`](<../src/app/(dashboard)/agents/page.tsx>) follows the same pattern, using the agents loader and `trpc.agents.getMany.queryOptions({ ...filters })`.

The prefetch is started with `void` rather than awaited. The query client is dehydrated into the boundary so the matching client query can reuse the prefetched state or continue suspending while it resolves.

## Client-side URL state and tRPC queries

The client hooks mirror the server parser definitions using nuqs `useQueryStates`:

- [`useMeetingsFilters`](../src/modules/meetings/hooks/use-meetings-filter.ts) exposes meeting filter state and a wrapped setter.
- [`useAgentsFilter`](../src/modules/agents/hooks/use-agents-filter.ts) exposes agent filter state and a wrapped setter.

Each hook returns a readonly tuple: `[filters, setFilters]`. The parser keys and defaults should match the corresponding `params.ts` map.

The views spread the current filter state into the matching tRPC query options:

- [`MeetingsView`](../src/modules/meetings/ui/views/meetings-view.tsx) calls `useSuspenseQuery(trpc.meetings.getMany.queryOptions({ ...filters }))`.
- [`AgentsView`](../src/modules/agents/ui/views/agents-view.tsx) calls `useSuspenseQuery(trpc.agents.getMany.queryOptions({ ...filters }))`.

Because the server prefetch and client query use the same procedure and parsed inputs, TanStack Query can hydrate the list data rather than treating the client query as a different request.

### Data flow

```mermaid
flowchart TD
  URL["Browser URL query string"]
  RSC["Next.js Server Component<br/>/meetings or /agents"]
  Loader["nuqs createLoader<br/>loadSearchParams(searchParams)"]
  Prefetch["tRPC queryOptions +<br/>queryClient.prefetchQuery"]
  Dehydrate["dehydrate(queryClient)<br/>HydrationBoundary"]
  Client["Client list view"]
  Hook["nuqs useQueryStates<br/>useMeetingsFilters / useAgentsFilter"]
  Query["useSuspenseQuery<br/>matching tRPC queryOptions"]
  Results["Filtered, paginated list"]

  URL --> RSC --> Loader --> Prefetch --> Dehydrate --> Client
  Client --> Hook
  Hook <--> URL
  Hook --> Query --> Results
  Dehydrate --> Query
```

## Page reset when filters change

The shared update helpers live in [`src/lib/filters.ts`](../src/lib/filters.ts). Each client hook wraps the nuqs setter so updates pass through the appropriate helper before they are written to query state.

### Meetings

`resolveMeetingsFilterUpdate(oldState, update)` accepts either a partial update, `null`, or a callback that returns a partial update or `null`.

It resolves callback updates first. If the resolved update changes `search`, `status`, or `agentId`, and the update does not explicitly include `page`, it adds `page: DEFAULT_PAGE`. An explicit page in the same update is preserved.

**Important:** changes to `from` or `to` alone do not currently trigger this automatic reset. If date-range changes should reset pagination, update the helper and its tests/consumers deliberately.

### Agents

`resolveAgentsFilterUpdate(oldState, update)` has the same update shape. It adds `page: DEFAULT_PAGE` when `search` changes and the update does not explicitly include `page`. An explicit page value is preserved.

Both helpers are re-exported from their respective hooks, along with their filter-state types.

### Clearing meeting filters

Two meeting helpers are also exported from `src/lib/filters.ts`:

- `hasActiveMeetingsFilters(filters)` returns whether any of `search`, `status`, `agentId`, `from`, or `to` is non-empty/truthy. It intentionally does not consider `page`.
- `getResetMeetingsFilters()` returns the empty/default filter values: `search: ""`, `status: null`, `agentId: ""`, `from: ""`, `to: ""`, and `page: DEFAULT_PAGE`.

These are reusable helpers; the current `MeetingsView` computes its own empty-state condition and does not call these two helpers directly. Its local condition also considers `page > 1`.

There are no equivalent exported clear-filter helpers for agents in the current `src/lib/filters.ts`.

## Pagination and out-of-bounds pages

[`src/components/data-pagination.tsx`](../src/components/data-pagination.tsx) exports `getClampedPage(page, totalPages)` and the `DataPagination` component.

`getClampedPage` first normalizes the effective total page count to a non-negative number. If at least one page exists, it clamps the requested page to the inclusive range from 1 through `totalPages`. If there are no pages, it returns 1 for display.

`DataPagination` uses that clamped value for the displayed page and for enabling/disabling Previous and Next. Its effect also corrects URL-backed state:

- If `totalPages > 0` and the current page exceeds it, it calls `onPageChange(totalPages)`.
- If the current page is below 1, it calls `onPageChange(1)`.
- When `totalPages` is zero, the effect does not force a page update based on the upper bound; the display still shows page 1 of 1.

The list views pass `setFilters({ page })` as `onPageChange`, so the corrected or user-selected page is written through the same nuqs state setter.

## Recipe: add a URL-synced filter

Use this sequence when adding a filter to an existing list.

1. **Choose the URL key and type.** Decide whether the value is a string, integer, enum, or another supported nuqs parser. Define the default and whether the default should be removed from the URL.
2. **Update the server parser.** Add the parser to the feature's `filtersSearchParams` in `src/modules/<feature>/params.ts`. Keep the key and default consistent with the client hook.
3. **Update the client filter-state type.** Add the field to the relevant state interface in `src/lib/filters.ts`. If a changed filter should reset pagination, add it to that feature's `resolve...FilterUpdate` comparison.
4. **Update the client hook.** Add the same parser and options to the `useQueryStates` map in `src/modules/<feature>/hooks/use-...-filter.ts`. Keep the wrapped setter so pagination reset logic still runs.
5. **Update the query input.** Ensure the relevant tRPC procedure accepts the new field and applies it to the query. Pass the parsed filters through the Server Component's existing `queryOptions({ ...filters })` prefetch and the Client Component's matching `useSuspenseQuery` call.
6. **Wire the UI.** Read the value from the hook and update it with `setFilters({ newKey: value })`. Avoid maintaining a separate local copy of a value that is meant to be URL state.
7. **Handle reset and empty states.** If the filter belongs to meetings, consider whether `getResetMeetingsFilters` and `hasActiveMeetingsFilters` should include it. Update those helpers if their semantics should include the new field.
8. **Verify both render paths.** Test a direct page load with the query string, changing the filter in the UI, browser back/forward navigation, page reset behavior, and the resulting tRPC data. Confirm the server parser and client hook produce the same input.

For a new list feature, also follow the established Server Component pattern: await its server loader, prefetch the same tRPC query, dehydrate the query client, and render the Client Component inside `HydrationBoundary`.

## Source reference

- [Root layout and NuqsAdapter](../src/app/layout.tsx)
- [Shared filter helpers and state types](../src/lib/filters.ts)
- [Pagination constants](../src/constants.ts)
- [DataPagination and getClampedPage](../src/components/data-pagination.tsx)
- [Meetings server parsers](../src/modules/meetings/params.ts)
- [Meetings client hook](../src/modules/meetings/hooks/use-meetings-filter.ts)
- [Agents server parsers](../src/modules/agents/params.ts)
- [Agents client hook](../src/modules/agents/hooks/use-agents-filter.ts)
- [Meetings Server Component](<../src/app/(dashboard)/meetings/page.tsx>)
- [Agents Server Component](<../src/app/(dashboard)/agents/page.tsx>)
- [Meetings client view](../src/modules/meetings/ui/views/meetings-view.tsx)
- [Agents client view](../src/modules/agents/ui/views/agents-view.tsx)
