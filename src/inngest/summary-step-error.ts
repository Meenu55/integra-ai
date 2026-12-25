import { NonRetriableError } from "inngest";

import { TranscriptError } from "@/modules/meetings/server/fetch-transcript";

/**
 * Let Inngest retry failures that can pass later. An oversized or malformed
 * file fails the run at once, and `onFailure` marks the meeting as failed.
 */
export function toSummaryStepError(error: unknown) {
  if (error instanceof TranscriptError && !error.retryable) {
    return new NonRetriableError(error.message, { cause: error });
  }
  return error;
}
