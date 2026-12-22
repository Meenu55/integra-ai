import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { formatCallDuration } from "../call-duration";

describe("formatCallDuration", () => {
  it("formats zero and sub-minute durations as MM:SS", () => {
    assert.equal(formatCallDuration(0), "00:00");
    assert.equal(formatCallDuration(9), "00:09");
    assert.equal(formatCallDuration(59), "00:59");
  });

  it("rolls minutes over without wrapping at one hour", () => {
    assert.equal(formatCallDuration(60), "01:00");
    assert.equal(formatCallDuration(3599), "59:59");
  });

  it("switches to HH:MM:SS at one hour", () => {
    assert.equal(formatCallDuration(3600), "01:00:00");
    assert.equal(formatCallDuration(3661), "01:01:01");
    assert.equal(formatCallDuration(7325), "02:02:05");
  });

  it("clamps negative and non-finite durations to zero", () => {
    assert.equal(formatCallDuration(-10), "00:00");
    assert.equal(formatCallDuration(Number.NaN), "00:00");
    assert.equal(formatCallDuration(Number.POSITIVE_INFINITY), "00:00");
  });

  it("floors fractional seconds", () => {
    assert.equal(formatCallDuration(61.9), "01:01");
  });
});
