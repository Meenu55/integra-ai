# Production Deployment Guide

This guide describes how to deploy Integra.AI to Vercel with Neon PostgreSQL, Better Auth, GitHub and Google OAuth, Stream Video/Chat, OpenAI, and Inngest Cloud.

Use a separate set of production credentials and services from local development. The examples below use `https://integra.example.com` as a placeholder domain; replace it with the HTTPS domain assigned to your Vercel project. Never paste real credentials into this guide, source control, issue comments, or logs.

## 1. Deployment overview

The production request and event flow is:

- Vercel hosts the Next.js application and its API routes.
- Neon provides the PostgreSQL database accessed through Drizzle.
- Better Auth handles email/password and configured social sign-in.
- Stream sends call and chat events to `/api/webhook`.
- Inngest Cloud invokes the functions served at `/api/inngest`.
- OpenAI powers the live meeting agent and meeting-summary/Ask AI features.

Deploy the application before registering provider callbacks and webhook destinations, so the production domain is known and the endpoints are reachable.

## 2. Pre-deployment checklist

Before deploying:

- [ ] Confirm the production Vercel project is connected to the intended repository and branch.
- [ ] Create a production Neon project/database. Do not point production at a development database.
- [ ] Prepare production Better Auth, OAuth, Stream, OpenAI, and Inngest credentials.
- [ ] Review the environment-variable list in [Section 3](#3-vercel-environment-variables).
- [ ] Run the project checks from the repository root:

  ```bash
  npm run lint
  npm run build
  ```

- [ ] Apply the current Drizzle schema to the intended production Neon database, following [Section 4](#4-prepare-the-neon-database).

The repository's lint script is `next lint`; if it fails because of the installed Next.js/tooling version, record the actual output and resolve or report it rather than treating the check as passed. Do not run a production schema push until you have reviewed the changes Drizzle proposes and confirmed the target database.

## 3. Vercel environment variables

### Add the variables

In Vercel, open the project and go to **Settings → Environment Variables**. Add the variables below for the **Production** environment. Add Preview or Development values separately only if those deployments should use separate service resources.

The names below match the root `env.example` exactly (16 entries). The value examples are deliberately placeholders; use the credentials issued by each provider.

| Variable | Scope | Production configuration |
|---|---|---|
| `DATABASE_URL` | Server secret | Neon PostgreSQL connection URL, including the SSL requirement supplied by Neon. |
| `BETTER_AUTH_SECRET` | Server secret | A strong, unique, randomly generated production secret. Do not reuse the template placeholder or a development secret. |
| `BETTER_AUTH_URL` | Server configuration | The deployed HTTPS origin, e.g. `https://integra.example.com`. |
| `GITHUB_CLIENT_ID` | Server configuration | Client ID for the production GitHub OAuth App. |
| `GITHUB_CLIENT_SECRET` | Server secret | Client secret for that same GitHub OAuth App. |
| `GOOGLE_CLIENT_ID` | Server configuration | Client ID for the production Google OAuth client. |
| `GOOGLE_CLIENT_SECRET` | Server secret | Client secret for that same Google OAuth client. |
| `STREAM_API_KEY` | Unused template entry | Present in `env.example`, but not referenced by the current application source. The app uses the Video- and Chat-specific keys below. |
| `STREAM_API_SECRET` | Unused template entry; secret if retained | Present in `env.example`, but not referenced by the current application source. Do not confuse it with either product-specific secret. |
| `NEXT_PUBLIC_STREAM_VIDEO_API_KEY` | Public | Stream Video API key. The `NEXT_PUBLIC_` prefix exposes it to browser code. |
| `STREAM_VIDEO_SECRET_KEY` | Server secret | Secret for the same Stream app; used by the server-side Video client and webhook signature verification. |
| `NEXT_PUBLIC_STREAM_CHAT_API_KEY` | Public | Stream Chat API key. The `NEXT_PUBLIC_` prefix exposes it to browser code. |
| `STREAM_CHAT_SECRET_KEY` | Server secret | Secret for the same Stream app; used for server-side Chat operations. |
| `OPENAI_API_KEY` | Server secret | Production OpenAI API key used by the webhook and Inngest summarization function. |
| `INNGEST_SIGNING_KEY` | Server secret | Signing key for the production Inngest environment. Configure it in Inngest Cloud and Vercel. |
| `NEXT_PUBLIC_APP_URL` | Public | The deployed HTTPS origin, e.g. `https://integra.example.com`; used by the application for server-side tRPC URL configuration. |

Only the three `NEXT_PUBLIC_*` variables are intended to be exposed to the browser. Never add a secret, token, database URL, OAuth client secret, or signing key under a `NEXT_PUBLIC_*` name.

The two generic Stream variables are retained in the template for compatibility/documentation, but the current source initializes Stream with `NEXT_PUBLIC_STREAM_VIDEO_API_KEY`, `STREAM_VIDEO_SECRET_KEY`, `NEXT_PUBLIC_STREAM_CHAT_API_KEY`, and `STREAM_CHAT_SECRET_KEY`. Do not substitute the generic pair for these values.

### Generate a production auth secret

Generate a high-entropy value using a trusted local terminal, for example:

```bash
openssl rand -base64 32
```

Copy the output directly into Vercel's `BETTER_AUTH_SECRET` field. Do not commit it or paste it into a public issue or pull request.

### Set the production application URLs

Set both URL variables to the same canonical HTTPS origin:

```text
BETTER_AUTH_URL=https://integra.example.com
NEXT_PUBLIC_APP_URL=https://integra.example.com
```

Replace the example host with the actual Vercel production domain or your configured custom domain. Do not include a trailing slash or an API path. If you change the production domain later, update both values and the OAuth callback registrations, then redeploy.

## 4. Prepare the Neon database

1. Create or select the Neon project intended for production.
2. Create the production database and database role.
3. In the Neon dashboard, copy its PostgreSQL connection string. Ensure it targets the production database and includes `sslmode=require`.
4. Add that URL to Vercel as `DATABASE_URL`.
5. Before applying the schema, run the push from a trusted local checkout with the production URL explicitly supplied to the shell. The Drizzle CLI loads `dotenv/config`; it does not automatically load Next.js's `.env.local`.

macOS/Linux:

```bash
DATABASE_URL='postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require' npm run db:push
```

Windows PowerShell:

```powershell
$env:DATABASE_URL = "postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require"
npm run db:push
```

Replace the sample URL with the real Neon connection string locally; never commit it. Review the schema changes Drizzle reports and confirm the database target before approving the push. Take an appropriate backup or snapshot and follow your team's migration/change process before modifying a database that contains production data.

The application uses Drizzle's Neon HTTP driver in `src/db/index.ts`, and `drizzle.config.ts` reads `DATABASE_URL` for the CLI. Do not run `npm run db:push` against a development URL when preparing production, or against production merely to test a local change.

## 5. Configure Better Auth and OAuth callbacks

Better Auth is initialized in `src/lib/auth.ts` with GitHub and Google social providers and email/password authentication. Configure the production OAuth applications with the exact callback URLs below.

### GitHub OAuth App

1. Open GitHub **Settings → Developer settings → OAuth Apps**.
2. Create or select the OAuth App dedicated to this production deployment.
3. Set its **Authorization callback URL** to:

   ```text
   https://integra.example.com/api/auth/callback/github
   ```

4. Copy its client ID and client secret into Vercel as `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`.

### Google OAuth client

1. Open the relevant project in Google Cloud Console and go to **APIs & Services → Credentials**.
2. Create or select an OAuth 2.0 Client ID for the production web application.
3. Add this exact **Authorized redirect URI**:

   ```text
   https://integra.example.com/api/auth/callback/google
   ```

4. Copy the client ID and client secret into Vercel as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
5. Complete any required OAuth consent-screen configuration, publishing, and test-user setup for the app's audience.

The callback path is provider-specific; do not use the site root or the Stream webhook path. Keep the OAuth client IDs and secrets paired with the same provider application. If you use a custom domain instead of the Vercel-provided domain, register the custom-domain callbacks and make it the canonical value of both application URL variables.

Email/password authentication is enabled in the current Better Auth configuration. GitHub and Google sign-in require their respective client ID/secret pairs. If a provider is not enabled for the deployment, do not expect its social sign-in flow to work.

## 6. Configure Stream production webhooks

The production webhook route is implemented in `src/app/api/webhook/route.ts`. It accepts Stream `POST` requests and verifies the request signature using the server-side Stream Video client initialized with `NEXT_PUBLIC_STREAM_VIDEO_API_KEY` and `STREAM_VIDEO_SECRET_KEY`.

1. Open the Stream Dashboard and select the production Stream application whose Video and Chat credentials you placed in Vercel.
2. In the app's webhook settings, register the production endpoint:

   ```text
   https://integra.example.com/api/webhook
   ```

3. Subscribe to the event types required by the application. The current route contains handlers for:
   - `call.session_started`
   - `call.session_participant_left`
   - `call.session_ended`
   - `call.transcription_ready`
   - `call.recording_ready`
   - `message.new`
4. Confirm the Stream app's Video API key and secret match `NEXT_PUBLIC_STREAM_VIDEO_API_KEY` and `STREAM_VIDEO_SECRET_KEY` in Vercel.
5. After deployment, use Stream's webhook delivery/log view to confirm requests reach the production route and receive successful responses.

**Important implementation detail:** the current route uses `streamVideo.verifyWebhook(body, signature)` for every event, including `message.new`. It requires the `x-signature` and `x-api-key` headers, but only verifies the signature; it checks that the API-key header exists and does not compare its value against a separate environment variable. It does not use a separate Chat webhook signature verifier. Confirm that the webhook configuration and signatures are compatible with this implementation before relying on Chat webhook delivery in production. Do not assume that adding a Chat secret to Vercel changes the verifier.

The route's handler branches are the source of truth for supported behavior. Other event types may receive an acknowledgement without triggering application work. Enable only the events needed by the application and verify each required event using a real test meeting.

## 7. Sync Inngest Cloud

The Inngest endpoint is served by the Next.js route in `src/app/api/inngest/route.ts`. It exposes the `GET`, `POST`, and `PUT` handlers and registers the `meetingsProcessing` function.

1. Create or select the production app/environment in Inngest Cloud.
2. Deploy the application to Vercel so the production endpoint is reachable.
3. In the Inngest app's sync/connect settings, set the application endpoint to:

   ```text
   https://integra.example.com/api/inngest
   ```

4. Configure the production `INNGEST_SIGNING_KEY` in Vercel and in the matching Inngest Cloud environment. Use the key supplied for that environment; do not reuse a development key.
5. Trigger a sync from Inngest Cloud (or use its endpoint sync action) and confirm that the app's `meetingsProcessing` function is discovered.
6. Check the Inngest dashboard for successful sync and function execution after a test meeting produces a `meetings/processing` event.

The application sends the `meetings/processing` event after receiving a Stream transcription-ready event. The function fetches the transcript, adds speaker information, generates a summary with OpenAI, and updates the meeting record. A successful endpoint sync confirms function discovery; it does not by itself prove that database access, transcript retrieval, or OpenAI execution works. Test the complete event flow.

## 8. Deploy and verify on Vercel

1. Push the reviewed changes to the branch configured for production.
2. In Vercel, confirm all required Production environment variables are present and assigned to the correct environment.
3. Deploy the project. Vercel should detect Next.js; use the repository's normal `npm run build` build command unless the project settings intentionally override it.
4. If you add or change environment variables after a deployment, trigger a new deployment so the build and runtime receive the updated values.
5. Once the deployment is ready, verify:
   - The application loads over HTTPS on the canonical domain.
   - Email/password authentication works.
   - Each configured OAuth provider completes sign-in and returns to the application.
   - A test meeting can use Stream Video and the AI agent.
   - Stream webhook deliveries to `/api/webhook` are successful.
   - A transcription-ready event reaches Inngest and the summary function completes.
   - The resulting meeting data is persisted in the production Neon database.

Use provider dashboards and Vercel function logs to diagnose failures. Redact tokens, signatures, session cookies, database URLs, and personal meeting content before sharing logs.

## 9. Production security checklist

- [ ] Use separate production credentials; rotate any secret that has been exposed.
- [ ] Keep `DATABASE_URL`, `BETTER_AUTH_SECRET`, OAuth client secrets, Stream secrets, `OPENAI_API_KEY`, and `INNGEST_SIGNING_KEY` server-side.
- [ ] Never put secrets in `NEXT_PUBLIC_*` variables. Those values are bundled for browser access.
- [ ] Use HTTPS callback and webhook URLs and keep provider redirect URIs restricted to the intended production domain.
- [ ] Keep development, preview, and production databases and provider credentials separated.
- [ ] Review database schema changes and take a backup/snapshot before production changes.
- [ ] Verify webhook signatures and Inngest sync/execution in their provider dashboards.
- [ ] Do not commit `.env`, `.env.local`, exported credentials, or real secret values.
- [ ] Re-deploy after changing Vercel environment variables and re-sync Inngest if the endpoint or environment changes.

## 10. Troubleshooting

| Symptom | Checks |
|---|---|
| Authentication callback fails | Confirm `BETTER_AUTH_URL` is the deployed HTTPS origin and the provider's redirect URI exactly matches the corresponding callback path. Check that the client ID and secret belong to the same OAuth app. |
| Database connection or query fails | Confirm `DATABASE_URL` targets the intended Neon database, includes SSL configuration, and is set in the Vercel Production environment. |
| Stream webhook returns HTTP 400 | The route requires both `x-signature` and `x-api-key`; inspect the delivery headers and configured endpoint. |
| Stream webhook returns HTTP 401 | Signature verification failed. Confirm the Video API key/secret pair matches the Stream app and that the request is signed with the secret expected by the current Video verifier. |
| Webhook returns an event-specific error | Check the event payload and required meeting/agent records. The route can return HTTP 400 for missing event fields and HTTP 404 for missing records. |
| Inngest does not show the function | Confirm the deployed `/api/inngest` URL is reachable, `INNGEST_SIGNING_KEY` belongs to the selected Inngest environment, and sync completed successfully. |
| Inngest function is discovered but fails | Inspect the function run for transcript-fetch, Neon database, and OpenAI errors. Confirm the production database contains the referenced meeting and the OpenAI key has access/quota. |
| Environment change has no effect | Confirm the variable is assigned to the correct Vercel environment and redeploy the project. |

For local development and the ngrok webhook workflow, see the README and [Stream Webhook & Local Tunneling Setup](../CONTRIBUTING.md#stream-webhook--local-tunneling-setup).
