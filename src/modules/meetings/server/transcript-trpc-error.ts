import { TRPCError } from "@trpc/server";

import { TranscriptError } from "./fetch-transcript";

/** Turn a transcript failure into an error the meeting page can show. */
export function toTranscriptTRPCError(error: unknown): TRPCError {
  const code = error instanceof TranscriptError ? error.code : undefined;

  switch (code) {
    case "TIMEOUT":
      return new TRPCError({
        code: "GATEWAY_TIMEOUT",
        message: "The transcript request timed out. Please try again.",
        cause: error,
      });
    case "NETWORK":
      return new TRPCError({
        code: "SERVICE_UNAVAILABLE",
        message: "Unable to retrieve the transcript. Please try again.",
        cause: error,
      });
    case "HTTP":
      return new TRPCError({
        code: "BAD_GATEWAY",
        message: "Unable to retrieve the transcript. Please try again.",
        cause: error,
      });
    case "TOO_LARGE":
      return new TRPCError({
        code: "PAYLOAD_TOO_LARGE",
        message: "This transcript is too large to display.",
        cause: error,
      });
    default:
      return new TRPCError({
        code: "BAD_GATEWAY",
        message: "The transcript could not be read. Please try again.",
        cause: error,
      });
  }
}
