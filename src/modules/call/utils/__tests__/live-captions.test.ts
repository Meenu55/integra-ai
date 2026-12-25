import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  formatLiveCaptionTimestamp,
  formatLiveCaptionsForCopy,
  isNewLiveCaption,
  type LiveCaption,
} from "../live-captions";

const caption: LiveCaption = {
  speakerId: "speaker-1",
  speakerName: "Alex",
  startTime: new Date(2026, 11, 25, 10, 15, 30).toISOString(),
  endTime: new Date(2026, 11, 25, 10, 15, 32).toISOString(),
  text: "Hello there.",
};

describe("live captions", () => {
  it("ignores exact duplicate events but retains distinct same-time segments", () => {
    const seenKeys = new Set<string>();

    assert.equal(isNewLiveCaption(seenKeys, caption), true);
    assert.equal(isNewLiveCaption(seenKeys, caption), false);
    assert.equal(
      isNewLiveCaption(seenKeys, { ...caption, text: "Another segment" }),
      true
    );
    assert.equal(
      isNewLiveCaption(seenKeys, { ...caption, endTime: "later" }),
      true
    );
    assert.equal(
      isNewLiveCaption(seenKeys, { ...caption, speakerId: "speaker-2" }),
      true
    );
    assert.equal(
      isNewLiveCaption(seenKeys, { ...caption, endTime: "" }),
      true
    );
    assert.equal(
      isNewLiveCaption(seenKeys, { ...caption, endTime: "" }),
      false
    );
  });

  it("does not deduplicate captions when speaker or timestamp identity is missing", () => {
    const seenKeys = new Set<string>();
    const missingSpeaker = { ...caption, speakerId: "" };
    const missingTimestamp = { ...caption, startTime: "" };

    assert.equal(isNewLiveCaption(seenKeys, missingSpeaker), true);
    assert.equal(isNewLiveCaption(seenKeys, missingSpeaker), true);
    assert.equal(isNewLiveCaption(seenKeys, missingTimestamp), true);
    assert.equal(isNewLiveCaption(seenKeys, missingTimestamp), true);
  });

  it("formats event timestamps as local clock times and preserves invalid values", () => {
    assert.equal(formatLiveCaptionTimestamp(caption.startTime), "10:15:30");
    assert.equal(formatLiveCaptionTimestamp("not-a-timestamp"), "not-a-timestamp");
    assert.equal(formatLiveCaptionTimestamp(""), "Time unavailable");
  });

  it("formats the transcript for copying with speaker names and timestamps", () => {
    assert.equal(
      formatLiveCaptionsForCopy([caption]),
      "[10:15:30] Alex: Hello there."
    );
    assert.equal(
      formatLiveCaptionsForCopy([{ ...caption, startTime: "" }]),
      "[Time unavailable] Alex: Hello there."
    );
  });
});
