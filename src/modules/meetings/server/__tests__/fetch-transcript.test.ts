import { after, before, describe, it } from "node:test";
import assert from "node:assert";
import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { NonRetriableError } from "inngest";

import { toSummaryStepError } from "@/inngest/summary-step-error";

import {
  fetchTranscriptText,
  parseTranscript,
  TranscriptError,
  type TranscriptErrorCode,
} from "../fetch-transcript";
import { toTranscriptTRPCError } from "../transcript-trpc-error";

const LINE = JSON.stringify({
  speaker_id: "user-1",
  type: "speech",
  text: "Héllo 👋",
  start_ts: 0,
  stop_ts: 900,
});
const SIZE = Buffer.byteLength(LINE);

let sentChunks = 0;
let streamClosed = false;

const routes: Record<string, RequestListener> = {
  "/ok": (_, res) => res.end(LINE),
  "/empty": (_, res) => res.end(" \n\n"),
  "/missing": (_, res) => res.writeHead(404).end("not found"),
  "/no-answer": () => {},
  "/stalled-body": (_, res) => void res.write(LINE),
  // One byte per chunk splits the accent and the emoji.
  "/split": (_, res) => {
    const bytes = Buffer.from(LINE);
    let i = 0;
    const next = () => {
      if (i === bytes.length) return res.end();
      res.write(bytes.subarray(i, ++i));
      setImmediate(next);
    };
    next();
  },
  // Never ends and sends no Content-Length.
  "/endless": (_, res) => {
    const timer = setInterval(() => {
      sentChunks++;
      res.write("x".repeat(1024));
    }, 1);
    res.on("close", () => {
      clearInterval(timer);
      streamClosed = true;
    });
  },
};

describe("transcript download", () => {
  let server: Server;
  let base: string;

  before(async () => {
    server = createServer((req, res) => routes[req.url!](req, res));
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve)
    );
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(() => {
    server.closeAllConnections();
    server.close();
  });

  const rejectsWith = (
    path: string,
    code: TranscriptErrorCode,
    options: { timeoutMs?: number; maxBytes?: number } = {}
  ) =>
    assert.rejects(
      fetchTranscriptText(base + path, { timeoutMs: 5_000, ...options }),
      (error) => error instanceof TranscriptError && error.code === code
    );

  it("returns the full text, also when characters are split over chunks", async () => {
    for (const path of ["/ok", "/split"]) {
      assert.strictEqual(
        await fetchTranscriptText(base + path, { timeoutMs: 5_000 }),
        LINE
      );
    }
  });

  it("accepts a file of exactly the limit and rejects one byte more", async () => {
    for (const path of ["/ok", "/split"]) {
      assert.strictEqual(
        await fetchTranscriptText(base + path, {
          timeoutMs: 5_000,
          maxBytes: SIZE,
        }),
        LINE
      );
      await rejectsWith(path, "TOO_LARGE", { maxBytes: SIZE - 1 });
    }
  });

  it("stops downloading an endless response at the limit", async () => {
    await rejectsWith("/endless", "TOO_LARGE", { maxBytes: 4 * 1024 });
    for (let i = 0; i < 100 && !streamClosed; i++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.strictEqual(streamClosed, true);
    assert.ok(sentChunks < 200, `server sent ${sentChunks} chunks`);
  });

  it("times out when there is no answer or the body stalls", async () => {
    await Promise.all([
      rejectsWith("/no-answer", "TIMEOUT", { timeoutMs: 100 }),
      rejectsWith("/stalled-body", "TIMEOUT", { timeoutMs: 100 }),
    ]);
  });

  it("reports HTTP errors, empty files and network failures", async () => {
    await rejectsWith("/missing", "HTTP");
    await rejectsWith("/empty", "EMPTY");
    await assert.rejects(
      fetchTranscriptText("http://127.0.0.1:1/", { timeoutMs: 5_000 }),
      (error) => error instanceof TranscriptError && error.code === "NETWORK"
    );
  });
});

describe("parseTranscript", () => {
  it("reads LF and CRLF files and skips blank lines", () => {
    const items = parseTranscript(`${LINE}\r\n\r\n${LINE}\n\n`);
    assert.strictEqual(items.length, 2);
    assert.strictEqual(items[1].text, "Héllo 👋");
  });

  it("rejects the file when a line is malformed and says which one", () => {
    for (const bad of ['{"speaker_id": "us', "<html>", "null", "42", "[]"]) {
      assert.throws(
        () => parseTranscript(`${LINE}\n${bad}`),
        (error) =>
          error instanceof TranscriptError &&
          error.code === "MALFORMED" &&
          error.message.includes("entry 2")
      );
    }
  });
});

describe("transcript failure handling", () => {
  const failure = (code: TranscriptErrorCode) => new TranscriptError(code, code);

  it("retries summary steps only for failures that can pass later", () => {
    for (const code of ["TIMEOUT", "NETWORK", "HTTP", "EMPTY"] as const) {
      const error = failure(code);
      assert.strictEqual(toSummaryStepError(error), error);
    }
    for (const code of ["TOO_LARGE", "MALFORMED"] as const) {
      assert.ok(toSummaryStepError(failure(code)) instanceof NonRetriableError);
    }
    const other = new Error("database is down");
    assert.strictEqual(toSummaryStepError(other), other);
  });

  it("maps each failure to a tRPC code for the meeting page", () => {
    const expected = {
      TIMEOUT: "GATEWAY_TIMEOUT",
      NETWORK: "SERVICE_UNAVAILABLE",
      HTTP: "BAD_GATEWAY",
      TOO_LARGE: "PAYLOAD_TOO_LARGE",
      MALFORMED: "BAD_GATEWAY",
    } as const;
    for (const [code, trpcCode] of Object.entries(expected)) {
      assert.strictEqual(
        toTranscriptTRPCError(failure(code as TranscriptErrorCode)).code,
        trpcCode
      );
    }
    assert.strictEqual(toTranscriptTRPCError(new Error("?")).code, "BAD_GATEWAY");
  });
});
