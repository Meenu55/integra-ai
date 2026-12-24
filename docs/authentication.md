# Better Auth Authentication and Sessions

This guide describes the authentication implementation currently in Integra.AI. It is based on the source files listed in the [project structure](./architecture.md), especially [`src/lib/auth.ts`](../src/lib/auth.ts), [`src/lib/auth-client.ts`](../src/lib/auth-client.ts), [`src/app/api/[...all]/route.ts`](../src/app/api/[...all]/route.ts), [`src/trpc/init.ts`](../src/trpc/init.ts), and [`src/db/schema.ts`](../src/db/schema.ts).

## Architecture overview

Integra.AI uses Better Auth as the authentication service, Drizzle as its PostgreSQL adapter, and React helpers for browser-side calls:

```text
Browser UI
  └─ authClient (better-auth/react)
       └─ /api/* request
            └─ Next.js wildcard route
                 └─ Better Auth handler
                      └─ Drizzle adapter → PostgreSQL

tRPC request
  └─ protectedProcedure
       └─ auth.api.getSession(request headers)
            ├─ no session → TRPCError(UNAUTHORIZED)
            └─ session → ctx.auth (session and user)
```

The server singleton in [`src/lib/auth.ts`](../src/lib/auth.ts) owns Better Auth configuration. [`src/lib/auth-client.ts`](../src/lib/auth-client.ts) creates the browser client. The Next.js route delegates HTTP handling to Better Auth. tRPC procedures validate the incoming request's headers on the server before exposing the authenticated session to a protected procedure.

## Better Auth configuration

### `src/lib/auth.ts`

The module exports one `auth` instance created with `betterAuth({ ... })`. It configures:

- **Drizzle/PostgreSQL adapter:** `drizzleAdapter(db, { provider: "pg", schema: { ...schema } })` connects Better Auth to the shared database client from [`src/db/index.ts`](../src/db/index.ts) and the tables in [`src/db/schema.ts`](../src/db/schema.ts).
- **Email/password:** `emailAndPassword.enabled` is `true`. The application can therefore create accounts and sign users in with an email and password.
- **GitHub OAuth:** `socialProviders.github` reads `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`.
- **Google OAuth:** `socialProviders.google` reads `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
- **Sessions:** Better Auth persists sessions through the adapter. The repository does not set a custom session duration or additional session options in `auth.ts`; the database includes `expiresAt`, which Better Auth uses for expiration checks.

The values are read from `process.env` on the server. The application-level authentication variables are:

| Variable | Use | Required for |
| --- | --- | --- |
| `DATABASE_URL` | PostgreSQL connection used by Drizzle and Better Auth | Authentication and database access |
| `BETTER_AUTH_SECRET` | Better Auth signing/authentication secret | Authentication |
| `BETTER_AUTH_URL` | Application base URL | Authentication and callbacks |
| `GITHUB_CLIENT_ID` | GitHub OAuth client ID | GitHub sign-in only |
| `GITHUB_CLIENT_SECRET` | GitHub OAuth client secret | GitHub sign-in only |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID | Google sign-in only |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret | Google sign-in only |

Email/password is the local authentication path and does not require OAuth credentials. OAuth credentials are optional unless that provider is used. Keep all secret values server-side; do not put them in `NEXT_PUBLIC_*` variables.

## Client authentication

[`src/lib/auth-client.ts`](../src/lib/auth-client.ts) creates the client with `createAuthClient({})` from `better-auth/react` and exports it as `authClient`.

The current sign-in and sign-up views use these methods:

```ts
await authClient.signUp.email({
  name,
  email,
  password,
  callbackURL: "/",
});

await authClient.signIn.email({
  email,
  password,
  callbackURL: "/",
});

await authClient.signIn.social({
  provider: "github", // or "google"
  callbackURL: "/",
});
```

The actual views provide success and error callbacks and navigate to `/` after a successful email flow. [`DashboardUserButton`](../src/modules/dashboard/ui/components/dashboard-user-button.tsx) calls `authClient.useSession()` to read the current client-side session. While the query is pending, or when no user is present, it renders no user menu. Its logout action calls `authClient.signOut()` and navigates to `/sign-in` after success.

`useSession()` is a client-side view of the session. It does not replace server-side validation: protected server procedures validate the request again.

## Account Settings & Session Management

The authenticated account settings page is available at `/settings`. It lets users update their display name and avatar URL, change their password, and review or revoke active sessions. Email is shown as read-only. The implementation is in [`src/app/(dashboard)/settings/page.tsx`](../src/app/%28dashboard%29/settings/page.tsx) and [`src/modules/settings/ui/views/settings-view.tsx`](../src/modules/settings/ui/views/settings-view.tsx).

### Server-side loading and authentication

The `/settings` route is a Next.js Server Component. It reads the request headers with `headers()` and calls `auth.api.getSession({ headers })`. If there is no session, it redirects to `/sign-in`; the settings UI is not rendered.

For an authenticated request, the page calls `auth.api.listSessions({ headers })` to obtain the user's sessions on the server. If the result is an array, it becomes the initial session list; if the call throws or does not return an array, the page passes an empty list. The page passes the authenticated `session.user`, the current session's token, and this initial list to the client-side `SettingsView` as `user`, `currentSessionToken`, and `initialSessions`.

This keeps the initial authentication check and session lookup on the server. Profile, password, and session-management actions run in the client component through `authClient`; Better Auth handles those requests.

### Profile management

The profile form lets the user edit their **display name** and optional **avatar URL**. Email is displayed but disabled, so it cannot be changed from this screen. The name is trimmed and must not be empty. The avatar value is trimmed and sent only when nonempty; the UI does not perform URL-format validation.

On submit, `SettingsView` calls:

```ts
await authClient.updateUser({
  name: trimmedName,
  image: image.trim() || undefined,
});
```

An error returned by Better Auth is shown in a toast using its message when available. Thrown errors also produce an error toast. On success, the UI shows a confirmation and calls `router.refresh()` so the server-rendered route data can be requested again.

### Password management

The password form requires the current password, a new password of at least 8 characters, and a confirmation that exactly matches the new password. These checks are performed in the client before the request. The form calls `authClient.changePassword` with the current and new passwords and the selected session-revocation option:

```ts
await authClient.changePassword({
  currentPassword,
  newPassword,
  revokeOtherSessions: revokeOtherOnPasswordChange,
});
```

The checkbox is enabled by default. When selected, `revokeOtherSessions: true` asks Better Auth to revoke sessions other than the session making the request. On success, the form clears the password fields. If the option was selected, the UI also reloads the session list; if it was not selected, it does not revoke other sessions or refresh that list. Better Auth errors and thrown errors are surfaced with error toasts.

### Session management

The active-session list is initially provided by the server-side `auth.api.listSessions` call. The client can refresh it with `authClient.listSessions()` after a password change that revokes other sessions.

For each session, the UI displays the user-agent string (or “Unknown device”), IP address (or “Unavailable”), and creation date. It marks the session matching `currentSessionToken` as **Current session**. Although the session records include an expiry value, the UI does not display it.

- **Revoke one session:** For a non-current session, the UI calls `authClient.revokeSession({ token })`. On success it removes that token from the displayed list. The current session has no individual revoke button.
- **Revoke other sessions:** When at least one other session is listed, the UI offers **Revoke All Others** and calls `authClient.revokeOtherSessions()`. On success it filters the local list to retain only the session whose token matches `currentSessionToken`.

These actions have different scopes: single-session revocation targets the selected token, while bulk revocation targets the other sessions and preserves the session making the request. The password form's `revokeOtherSessions` option uses the same “other sessions” behavior as the bulk action.

`currentSessionToken` is passed from the authenticated server session and is used by the client UI to identify the current session, suppress its individual revoke button, count other sessions, and retain it when updating the list after bulk revocation. It is a UI distinction; Better Auth performs the actual revocation.

If the initial server-side session listing fails, the page silently starts with an empty list. The client-side refresh only replaces the list when `authClient.listSessions()` returns an array; the current implementation does not show a separate refresh error.

### Settings navigation

[`DashboardUserButton`](../src/modules/dashboard/ui/components/dashboard-user-button.tsx) reads the current user with `authClient.useSession()` and renders no menu while that request is pending or when no user is available. On desktop it uses a dropdown menu; choosing **Settings** calls `router.push("/settings")`. On mobile it uses a drawer with a **Settings** button that also calls `router.push("/settings")`. The destination is the same; the navigation control differs by viewport.

## API route integration

[`src/app/api/[...all]/route.ts`](../src/app/api/[...all]/route.ts) exports the `GET` and `POST` handlers returned by:

```ts
toNextJsHandler(auth)
```

Because `[...all]` is a Next.js catch-all route under `src/app/api`, Better Auth receives the authentication API requests that reach this route, including the email/password and social-provider operations initiated by `authClient`. The route contains no separate authentication logic; configuration and persistence remain in `auth` and its Drizzle adapter.

## tRPC protected procedures

[`src/trpc/init.ts`](../src/trpc/init.ts) defines the tRPC helpers. `createTRPCContext` is cached and currently returns `{ userId: "user_123" }`. That value is a placeholder and is not the source of authentication for protected procedures.

`protectedProcedure` adds middleware that:

1. Reads the incoming request headers with `headers()` from `next/headers`.
2. Calls `auth.api.getSession({ headers: await headers() })`.
3. Throws `TRPCError({ code: "UNAUTHORIZED", message: "Unauthorized" })` when no session is returned.
4. On success, extends the procedure context with `auth: session`.

Inside a protected procedure, `ctx.auth` is the returned Better Auth session object. Its `user` member is the authenticated user, so application code can use `ctx.auth.user` and session fields without trusting a client-supplied user ID. Unauthenticated requests stop in middleware and do not reach the procedure resolver.

## Session lifecycle

1. **Creation:** Email/password sign-up or sign-in, or a completed GitHub/Google flow, is sent through Better Auth. Better Auth creates or finds the user and persists the session through the Drizzle adapter.
2. **Cookie handling:** Better Auth returns the authentication response and manages the session cookie through its Next.js handler. The repository does not manually set or read the cookie in the wildcard route.
3. **Validation:** Browser session reads use `authClient.useSession()`. Server-side tRPC protection calls `auth.api.getSession` with the current request headers for every protected request.
4. **Expiration:** The `session` table stores `expiresAt`. Better Auth determines whether the persisted session is still valid. No custom duration is configured in this repository, so the exact duration should not be inferred from the source.
5. **Invalidation:** `authClient.signOut()` asks Better Auth to sign out and invalidate the current session. The UI then redirects to `/sign-in`. Subsequent protected requests without a valid session receive `UNAUTHORIZED`.

## Database schema

The Better Auth tables are defined in [`src/db/schema.ts`](../src/db/schema.ts):

| Table | Purpose and relationships |
| --- | --- |
| `user` | Primary identity record. It stores `id`, name, unique email, email verification state, optional image, and timestamps. |
| `session` | A login session. It stores a unique session `token`, `expiresAt`, timestamps, optional IP address and user agent, and a required `userId` referencing `user.id`. Deleting a user cascades to sessions. |
| `account` | A credential/provider account linked to a user through `userId`. `providerId` and `accountId` identify the provider account; token fields support OAuth credentials and `password` supports the email/password account record. Deleting a user cascades to accounts. |
| `verification` | Temporary verification records identified by `identifier` and `value`, with an expiration timestamp and timestamps. It is available to Better Auth for verification workflows. |

The schema also contains application tables such as `agents` and `meetings`; those are outside the Better Auth lifecycle but reference `user.id` for ownership.

## Local development setup

These instructions are documentation only and use dummy placeholders.

### 1. Install dependencies

From the repository root:

```bash
npm install --legacy-peer-deps
```

### 2. Configure required variables

Copy [`env.example`](../env.example) to `.env.local`, then set the required authentication and database values:

```dotenv
DATABASE_URL="postgresql://DEV_USER:DEV_PASSWORD@DEV_HOST/DEV_DATABASE?sslmode=require"
BETTER_AUTH_SECRET="replace-with-a-long-random-development-secret"
BETTER_AUTH_URL="http://localhost:3000"
```

Use a development PostgreSQL/Neon database. Do not commit `.env.local` or real credentials.

### 3. Set up the local database

The Drizzle configuration reads `DATABASE_URL` and uses [`src/db/schema.ts`](../src/db/schema.ts). With `DATABASE_URL` available to the Drizzle CLI, apply the schema with:

```bash
npm run db:push
```

### 4. Test email/password authentication

With the application running through the repository's normal Next.js development workflow, open `/sign-up`, create a development account, and then use `/sign-in` with the same email and password. The views call Better Auth's email methods and redirect to `/` on success.

### 5. Optional GitHub OAuth

Create a GitHub OAuth App for local development and register:

```text
http://localhost:3000/api/auth/callback/github
```

Then set:

```dotenv
GITHUB_CLIENT_ID="YOUR_GITHUB_CLIENT_ID"
GITHUB_CLIENT_SECRET="YOUR_GITHUB_CLIENT_SECRET"
```

The GitHub button is optional; email/password does not depend on these variables.

### 6. Optional Google OAuth

Create a Google OAuth client for local development and register:

```text
http://localhost:3000/api/auth/callback/google
```

Then set:

```dotenv
GOOGLE_CLIENT_ID="YOUR_GOOGLE_CLIENT_ID"
GOOGLE_CLIENT_SECRET="YOUR_GOOGLE_CLIENT_SECRET"
```

The Google button is optional; email/password does not depend on these variables. If the local origin or port changes, update the provider callback URL and `BETTER_AUTH_URL` consistently.

## Authentication flow diagram

```mermaid
sequenceDiagram
    participant U as User
    participant C as Client UI/authClient
    participant R as Next.js wildcard route
    participant B as Better Auth
    participant D as Drizzle/PostgreSQL
    participant T as tRPC protectedProcedure

    U->>C: Submit email and password
    C->>R: Authentication request
    R->>B: Delegate via toNextJsHandler(auth)
    B->>D: Validate account credentials
    D-->>B: User/account result
    B->>D: Create session with expiresAt
    B-->>R: Authentication response + session cookie
    R-->>C: Return response
    C->>T: Authenticated tRPC request with cookie
    T->>B: auth.api.getSession(request headers)
    B->>D: Validate session token and expiration
    D-->>B: Session and user
    B-->>T: Authenticated session
    T-->>C: Protected procedure receives ctx.auth.user
```

## Troubleshooting

### Missing environment variables

Confirm that `.env.local` contains `DATABASE_URL`, `BETTER_AUTH_SECRET`, and `BETTER_AUTH_URL`. Add the provider-specific pair only when using GitHub or Google. Restart the Next.js process after changing environment files.

### Invalid OAuth credentials

Check that the client ID and secret belong to the same provider application, that the callback URL exactly matches the local origin and port, and that the variables are not accidentally prefixed with `NEXT_PUBLIC_`.

### Database connection errors

Verify the PostgreSQL URL, credentials, database availability, and `sslmode=require` where required by the provider. Ensure the Better Auth tables have been applied with the Drizzle database command.

### Invalid or expired sessions

Sign out and sign in again. Inspect the session record's `expiresAt` only in a safe development database. Confirm that requests still carry the Better Auth cookie and that `BETTER_AUTH_URL` matches the origin being used.

### Unauthorized tRPC requests

`protectedProcedure` returns `UNAUTHORIZED` when `auth.api.getSession` cannot find a valid session in the request headers. Make sure the request is made after sign-in and that cookies are preserved. Also note that the `userId: "user_123"` returned by `createTRPCContext` is currently a placeholder; it does not authenticate a request.

## Source references

- [`src/lib/auth.ts`](../src/lib/auth.ts)
- [`src/lib/auth-client.ts`](../src/lib/auth-client.ts)
- [`src/app/api/[...all]/route.ts`](../src/app/api/[...all]/route.ts)
- [`src/trpc/init.ts`](../src/trpc/init.ts)
- [`src/db/schema.ts`](../src/db/schema.ts)
- [`src/modules/auth/ui/views/sign-in-view.tsx`](../src/modules/auth/ui/views/sign-in-view.tsx)
- [`src/modules/auth/ui/views/sign-up-view.tsx`](../src/modules/auth/ui/views/sign-up-view.tsx)
- [`src/modules/dashboard/ui/components/dashboard-user-button.tsx`](../src/modules/dashboard/ui/components/dashboard-user-button.tsx)
- [`src/app/(dashboard)/settings/page.tsx`](../src/app/%28dashboard%29/settings/page.tsx)
- [`src/modules/settings/ui/views/settings-view.tsx`](../src/modules/settings/ui/views/settings-view.tsx)
- [`env.example`](../env.example)
- [`CONTRIBUTING.md`](../CONTRIBUTING.md)
