import type { StreamTranscriptItem } from "@/modules/meetings/types";

/**
 * Largest transcript we download. A typical line is about 200 bytes, so this
 * covers many hours of speech. It also stays below the 4 MB limit Inngest puts
 * on the output of one step, because the summary steps return the transcript.
 */
export const MAX_TRANSCRIPT_BYTES = 2 * 1024 * 1024;

export type TranscriptErrorCode =
  | "TIMEOUT"
  | "NETWORK"
  | "HTTP"
  | "TOO_LARGE"
  | "EMPTY"
  | "MALFORMED";

export class TranscriptError extends Error {
  constructor(
    readonly code: TranscriptErrorCode,
    message: string,
    options?: ErrorOptions
  ) {
    super(message, options);
    this.name = "TranscriptError";
  }

  /** Downloading the same file again cannot fix its size or its content. */
  get retryable() {
    return this.code !== "TOO_LARGE" && this.code !== "MALFORMED";
  }
}

interface FetchTranscriptOptions {
  /** Covers the whole download, not only the response headers. */
  timeoutMs: number;
  maxBytes?: number;
}

/**
 * Download a transcript as text. The body is counted while it arrives, and the
 * download stops as soon as it passes `maxBytes`. Nothing is cut off silently:
 * the caller gets the full text or a `TranscriptError`.
 */
export async function fetchTranscriptText(
  url: string,
  { timeoutMs, maxBytes = MAX_TRANSCRIPT_BYTES }: FetchTranscriptOptions
): Promise<string> {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response.ok) {
      await response.body?.cancel();
      throw new TranscriptError(
        "HTTP",
        `Transcript fetch failed with status ${response.status}`
      );
    }

    const text = await readTextWithinLimit(response, maxBytes);
    if (!text.trim()) {
      throw new TranscriptError("EMPTY", "Transcript response was empty");
    }
    return text;
  } catch (error) {
    if (error instanceof TranscriptError) throw error;
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new TranscriptError(
        "TIMEOUT",
        `Transcript fetch timed out after ${timeoutMs} ms`,
        { cause: error }
      );
    }
    throw new TranscriptError("NETWORK", "Transcript fetch failed", {
      cause: error,
    });
  }
}

async function readTextWithinLimit(response: Response, maxBytes: number) {
  const tooLarge = () =>
    new TranscriptError(
      "TOO_LARGE",
      `Transcript is larger than the ${maxBytes} byte limit`
    );

  // Content-Length can be missing or describe the compressed size, so it is
  // only an early exit. The count below is the real check.
  if (Number(response.headers.get("content-length")) > maxBytes) {
    await response.body?.cancel();
    throw tooLarge();
  }
  if (!response.body) return "";

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let received = 0;
  let text = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();

    received += value.byteLength;
    if (received > maxBytes) {
      await reader.cancel();
      throw tooLarge();
    }
    text += decoder.decode(value, { stream: true });
  }
}

/** Parse JSONL. One bad line rejects the file, so no speech is lost quietly. */
export function parseTranscript(text: string): StreamTranscriptItem[] {
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .map((line, index) => {
      let item: unknown;
      try {
        item = JSON.parse(line);
      } catch (error) {
        throw new TranscriptError(
          "MALFORMED",
          `Transcript entry ${index + 1} is not valid JSON`,
          { cause: error }
        );
      }
      if (typeof item !== "object" || item === null || Array.isArray(item)) {
        throw new TranscriptError(
          "MALFORMED",
          `Transcript entry ${index + 1} is not an object`
        );
      }
      return item as StreamTranscriptItem;
    });
}
