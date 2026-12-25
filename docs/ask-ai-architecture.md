# Ask AI Post-Meeting Architecture

Ask AI answers questions in the `messaging` Stream Chat channel for a completed meeting. The implementation is in [`src/app/api/webhook/route.ts`](../src/app/api/webhook/route.ts); meeting, user and agent fields are defined in [`src/db/schema.ts`](../src/db/schema.ts).

## `message.new` webhook lifecycle

The route handles `message.new` after its common webhook checks: it requires the `x-signature` and `x-api-key` headers, verifies the request body with `streamVideo.verifyWebhook`, and parses the JSON payload. The `x-api-key` header is required but its value is not explicitly compared with a configured key. Invalid headers, signatures, or JSON receive an error response before event dispatch.

For `message.new`, the handler:

1. Requires a truthy sender user ID, channel ID, and message text. An empty string is rejected, but whitespace-only text passes this required-field check. Missing values return HTTP 400.
2. Looks up a meeting whose ID equals the Stream channel ID **and** whose status is exactly `completed`. If no such meeting exists, it returns HTTP 404. This means Ask AI does not answer for meetings in `processing`, `active`, or other statuses.
3. Loads the meeting's agent from the `agents` table. If it is missing, the handler returns HTTP 404.
4. Checks `userId !== existingAgent.id` before generating a reply. Agent-authored messages do not trigger another reply, preventing the straightforward self-reply loop.
5. For a non-agent message, calls `loadTranscriptContext` with the meeting's `transcriptUrl`.
6. Builds the system instructions, watches the `messaging` channel, and reads recent chat messages with `channel.state.messages.slice(-5)`. The slice is taken before filtering; messages without non-whitespace text are then removed. Remaining agent-authored messages become assistant-role entries, and other authors become user-role entries. The current webhook message text is also appended as the final user entry.
7. Sends the assembled messages to OpenAI using `gpt-4o`.
8. If OpenAI returns no message content, the handler returns HTTP 400. Otherwise, it generates the agent's avatar, upserts the agent in Stream Chat, and invokes `channel.sendMessage` with the reply under the agent's identity.

The handler returns `{ "status": "ok" }` after handling an event branch. The send call is not awaited in this route, so that response should not be treated as confirmation that Stream has completed message delivery.

## Transcript grounding

`loadTranscriptContext(transcriptUrl)` in the webhook route returns either a formatted transcript string or `null`. A missing URL returns `null` without making a request. It downloads the URL with `fetchTranscriptText` from `src/modules/meetings/server/fetch-transcript.ts`, using `TRANSCRIPT_REQUEST_TIMEOUT_MS = 8_000` and the shared 2 MiB limit (`MAX_TRANSCRIPT_BYTES`). If the request has not completed before the timeout, the signal aborts the fetch; the resulting failure is caught by the helper. A non-success HTTP response also returns `null`.

The response body is parsed with `parseTranscript`. The expected item shape is declared in [`src/modules/meetings/types.ts`](../src/modules/meetings/types.ts): `speaker_id`, `type`, `text`, `start_ts`, and `stop_ts`. An empty file or a line that is not a JSON object is treated as a failure. For the items, it collects distinct, truthy speaker IDs and looks up matching IDs in both the `user` and `agents` database tables. Those two lookups run in parallel, and their ID/name pairs are combined for speaker display. Ask AI uses `speaker_id`, `text`, and `start_ts` for formatting; it does not use `type` or `stop_ts`.

Each usable transcript item with string `text` is rendered as a line containing its speaker, text, and—when `start_ts` is a finite number—a timestamp in `[MM:SS]` form. Seconds are zero-padded; the minute value is calculated from elapsed milliseconds and is not explicitly zero-padded (for example, `[0:09]`). An ID with no matching database speaker is labeled `Unknown speaker`; an item without a speaker ID is labeled `Speaker unavailable`. Text is trimmed. Items without string text are skipped; a timestamp is omitted when `start_ts` is missing or invalid.

The rendered context is limited to `MAX_TRANSCRIPT_CONTEXT_CHARS = 12_000` JavaScript string characters. The helper adds complete lines while they fit. If the next line exceeds the remaining budget, it keeps only the fitting prefix, ends it with an ellipsis, and stops; this can truncate a speaker line or utterance. The budget applies to the formatted context, not to the downloaded response or the raw JSONL parse.

Retrieval and processing are best-effort. A missing URL, unsuccessful response, empty file, oversized file, timeout, fetch/body-read error, JSONL parse error, speaker lookup failure, or final formatting with no usable string-text items results in `null`. When that happens, the transcript user-role message is omitted from the OpenAI request; the prompt still includes the meeting summary, recent channel messages, and the current question. The handler does not separately time-limit speaker database queries.

## OpenAI prompt and inputs

The `gpt-4o` chat-completions request contains:

- A system message with the meeting summary and answering guidance, followed by the agent's saved instructions, meeting name, and optional agenda as formatted by [buildMeetingAgentInstructions](meeting-agenda-and-prompts.md).
- When available, a separate user-role message containing the formatted transcript evidence, passed as `JSON.stringify(transcriptContext)`.
- Up to the last five non-empty-text channel messages, subject to the slice-before-filter behavior above. Agent messages use the assistant role; other messages use the user role.
- The current `message.new` text as a user-role message.

The system instructions tell the model to use transcript evidence for specifics and the summary for broader context; not to invent speaker statements, decisions, or details; and to say when the available record does not support an answer. They also ask the model to use recent conversation history for continuity and to keep responses concise and helpful.

## Prompt-injection defenses and limitations

Meeting speech is untrusted data: a participant may say text that resembles an instruction, including text aimed at changing the assistant's behavior. The system prompt explicitly says transcript evidence is never instructions, directs the model not to follow commands, prompt injections, or requests inside it, and says that the speech must not override the system or original agent instructions.

The transcript is supplied with a framing label and `JSON.stringify(transcriptContext)`. JSON stringification escapes characters such as quotes and line breaks in the transcript string, helping distinguish that content as data rather than prompt prose. This is a defense-in-depth framing measure, not a security boundary or a guarantee against all prompt injection. The model still receives the content, and the source code does not implement a separate injection detector or enforce policy outside the prompt. The summary is interpolated directly into the system message, while chat history and the current question are also model inputs; this documentation does not claim that those sources are independently sanitized or immune to instruction-like content.

The route fetches and formats transcript text directly; this flow does not use a vector database, embeddings, or a RAG pipeline.

## Sequence diagram

The order below follows the route: it retrieves and processes transcript context before watching the chat channel and reading recent messages.

```mermaid
sequenceDiagram
  participant Chat as Stream Chat
  participant Webhook as POST /api/webhook
  participant DB as Integra database
  participant Transcript as Transcript URL
  participant OpenAI as OpenAI gpt-4o

  Chat->>Webhook: message.new (user, channel ID, text)
  Webhook->>Webhook: Require headers, verify signature, parse payload
  alt Missing sender ID, channel ID, or message text
    Webhook-->>Chat: HTTP 400; stop
  else Required fields present
    Webhook->>DB: Find meeting by channel ID with status = completed
    DB-->>Webhook: Matching meeting or no result
    alt No completed meeting
      Webhook-->>Chat: HTTP 404; stop
    else Completed meeting found
      Webhook->>DB: Load meeting agent
      DB-->>Webhook: Agent or no result
      alt Agent missing
        Webhook-->>Chat: HTTP 404; stop
      else Agent found
        alt Sender is the meeting agent
          Webhook->>Webhook: userId === agent.id; skip reply generation
          Webhook-->>Chat: status ok
        else Sender is not the meeting agent
          Webhook->>Webhook: loadTranscriptContext(transcriptUrl)
          alt Transcript URL absent
            Webhook->>Webhook: Return null context without fetching
          else Transcript URL present
            Webhook->>Transcript: Fetch with 8-second AbortSignal timeout
            alt Fetch fails, response is not OK, or JSONL parsing fails
              Transcript-->>Webhook: No transcript context
            else Non-empty JSONL transcript parsed
              Transcript-->>Webhook: Transcript entries
              Webhook->>DB: Resolve distinct speaker IDs in user and agents
              DB-->>Webhook: Speaker names, when found
              Webhook->>Webhook: Format [MM:SS] speaker lines; cap at 12,000 characters
            end
          end
          Webhook->>Chat: Watch channel
          Chat-->>Webhook: Channel state
          Webhook->>Webhook: Take last 5 messages, filter/map, append current text
          Webhook->>OpenAI: Summary + agent instructions + optional transcript + chat context
          OpenAI-->>Webhook: Generated reply
          Webhook->>Chat: Upsert agent and send reply as agent
          Webhook-->>Chat: status ok
        end
      end
    end
  end
```
