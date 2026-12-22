# Troubleshooting & FAQ

This guide helps contributors troubleshoot common issues while setting up and running Integra.AI locally.

If you encounter an issue that is not covered here, check the project configuration, terminal output, and browser console before opening an issue.
## Environment Configuration

Before running the application locally:

1. Copy `env.example` to `.env.local`.
2. Configure the required environment variables with your own credentials.
3. Configure credentials for the integrations you intend to use.
4. Restart the development server after changing environment variables.

Never commit `.env.local` or share API keys, secrets, or database credentials.

---

## 1. Dependency Installation Issues

### Problem: `npm install` fails or reports dependency conflicts

**Possible cause:**

The project uses React 19, and some dependencies may have peer dependency compatibility conflicts.

**Solution:**

Install dependencies using the legacy peer dependency option:

```bash
npm install --legacy-peer-deps
```

If installation still fails:

1. Make sure you are using a supported Node.js and npm version.
2. Check your internet connection.
3. If you previously installed dependencies unsuccessfully, remove `node_modules` and retry the installation.
4. Avoid deleting or regenerating `package-lock.json` unless necessary.

**Verify:**

```bash
npm install --legacy-peer-deps
npm run dev
```

---

## 2. Database and Drizzle Issues

### Problem: Database connection fails

**Possible cause:**

- `DATABASE_URL` is missing or incorrect.
- The Neon database is unavailable.
- The connection string is incorrectly formatted.
- Database connection or SSL configuration is incorrect.

**Solution:**

1. Make sure you have configured your database connection in `.env.local`.
2. Verify that `DATABASE_URL` contains the correct Neon PostgreSQL connection string.
3. Check that your Neon database is active and accessible.
4. Ensure your connection string includes the appropriate SSL configuration required by your provider.
5. Make sure the connection string does not contain placeholder values such as `USER`, `PASSWORD`, `HOST`, or `DATABASE`.
6. If using Neon, copy the connection string from the Neon dashboard using the correct project, branch, and database. Keep the connection string private.

Do not share your database credentials publicly.

### Problem: Database tables are missing or schema changes are not reflected

**Possible cause:**

The Drizzle schema has not been pushed to the configured database.

**Solution:**

Run the database schema push command:

```bash
npm run db:push
```

### Problem: Drizzle Studio does not open or cannot connect

**Solution:**

1. Verify that `DATABASE_URL` is correctly configured.
2. Run the database schema push command if the database has not been initialized.
3. Start Drizzle Studio:

```bash
npm run db:studio
```

**Verify:**

Confirm that Drizzle Studio opens and displays the database tables.

---

## 3. Stream Webhooks and Ngrok Issues

### Problem: Webhook requests fail with "Missing signature or API key"

**Possible cause:**

The webhook request may not include the expected authentication or signature information, or the webhook configuration may not match the application's configuration.

**Solution:**

1. Check the Stream webhook configuration.
2. Verify that the required Stream credentials are configured in `.env.local`.
3. Make sure the webhook request is being sent to the correct endpoint.
4. Check the server terminal for the complete error message.

Do not disable signature or authentication validation to work around the error.

### Problem: Webhook validation fails or webhook events are not received locally

**Possible cause:**

The local application is not accessible to the external webhook provider, or the webhook URL is incorrectly configured.

**Solution:**

1. Make sure the Next.js development server is running.
2. Configure Ngrok to forward requests to your local application.
3. Configure your Ngrok static domain in the `dev:webhook` script in `package.json`.
4. Start the webhook development script:

```bash
npm run dev:webhook
```

5. Confirm that the webhook provider is configured to use the correct public webhook URL.

**Verify:**

Check the Ngrok terminal and application terminal for incoming webhook requests and errors.

---

## 4. Camera and Microphone Permission Issues

### Problem: Camera or microphone is not working in a meeting

**Possible cause:**

- Browser permissions are blocked.
- The camera or microphone is being used by another application.
- The wrong input device is selected.
- Browser access to media devices is unavailable.

**Solution:**

1. Open Integra.AI using `http://localhost:3000`.
2. When prompted, allow camera and microphone access.
3. If permissions were previously blocked, open your browser's site settings for localhost and enable camera and microphone permissions.
4. Close other applications that may be using the camera or microphone.
5. Refresh the page and try again.
6. Check that the correct input devices are selected.

**Verify:**

Join a meeting and confirm that your camera preview and microphone input are working.

---

## 5. OpenAI Realtime API Issues

### Problem: OpenAI API key errors or authentication failures

**Possible cause:**

- `OPENAI_API_KEY` is missing.
- The API key is invalid or incorrectly copied.
- The key is not available to the running application.

**Solution:**

1. Open `.env.local`.
2. Verify that `OPENAI_API_KEY` is configured correctly.
3. Make sure there are no extra spaces or quotation marks causing issues.
4. Restart the development server after updating environment variables.

Never expose your OpenAI API key in frontend code or commit it to GitHub.

### Problem: OpenAI requests fail due to quota or rate limits

**Possible cause:**

Your API account may have insufficient quota, billing limitations, or rate limits.

**Solution:**

1. Check your OpenAI API account usage and billing.
2. Verify that the API key belongs to the expected account or project.
3. Check the server logs for the exact API error.
4. Retry only after resolving the quota or rate-limit issue.

### Problem: Realtime API requests fail because of model access

**Possible cause:**

The API account may not have access to the model or functionality used by the application.

**Solution:**

1. Check the API error message.
2. Verify the model configuration used by the project.
3. Confirm that the API account has access to the required model.
4. Follow the current OpenAI API documentation for model availability.

**Verify:**

Try the feature again after correcting the key, account access, or quota issue.

---


## 6. Inngest Development Server Issues

### Problem: Inngest functions do not trigger locally

**Possible cause:**

The Inngest development server may not be running, or the Next.js application may not be connected to it.

**Solution:**

1. Make sure both Next.js and Inngest development servers are running.
2. Check the Next.js terminal for errors.
3. Open the Inngest development dashboard at `http://localhost:8288`.
4. Verify that the application and its functions are registered.

### Problem: Inngest functions are not synchronized with the application

**Possible cause:**

The Inngest development server cannot reach the application's Inngest endpoint, or the application has not registered its functions.

**Solution:**

1. Make sure both Next.js and Inngest development servers are running.
2. Check the Next.js terminal for errors.
3. Check the Inngest dashboard for application synchronization errors.
4. Verify that `INNGEST_SIGNING_KEY` is configured correctly in environments where it is required.
5. Restart the Inngest development server after fixing configuration issues.

The application's Inngest endpoint is `/api/inngest`. The local Inngest development server uses this endpoint to discover and synchronize registered functions.

**Verify:**

Confirm that the application's functions appear in the Inngest development dashboard and that test events can trigger them.

---

## Useful Development Commands

| Command | Purpose |
|---|---|
| `npm install --legacy-peer-deps` | Install dependencies |
| `npm run dev` | Start the Next.js development server |
| `npm run dev:webhook` | Start the webhook development setup |
| `npx inngest-cli@latest dev` | Start the Inngest development server |
| `npm run db:push` | Push the Drizzle schema to the database |
| `npm run db:studio` | Open Drizzle Studio |
| `npm run build` | Build the application |

---

## Still Having Issues?

If the problem persists:

1. Read the complete error message in the terminal.
2. Check the browser console for frontend errors.
3. Verify your environment variables.
4. Confirm that the required development services are running.
5. Search existing GitHub issues before creating a new issue.

When reporting a problem, include the steps to reproduce it and the relevant error message. Never include API keys, secrets, or database credentials in your report.
