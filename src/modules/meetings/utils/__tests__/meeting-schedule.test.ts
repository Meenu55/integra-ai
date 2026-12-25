import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  combineLocalDateAndTime,
  formatMeetingCountdown,
  parseScheduledAt,
} from "../meeting-schedule";

describe("meeting scheduling utilities", () => {
  it("combines the selected local date and time without shifting wall-clock fields", () => {
    const selectedDate = new Date(2026, 9, 15);
    const scheduledAt = combineLocalDateAndTime(selectedDate, "23:45");

    assert.ok(scheduledAt);
    assert.equal(scheduledAt.getFullYear(), 2026);
    assert.equal(scheduledAt.getMonth(), 9);
    assert.equal(scheduledAt.getDate(), 15);
    assert.equal(scheduledAt.getHours(), 23);
    assert.equal(scheduledAt.getMinutes(), 45);
    assert.equal(
      new Date(scheduledAt.toISOString()).getTime(),
      scheduledAt.getTime()
    );
  });

  it("rejects invalid time strings and invalid dates", () => {
    const selectedDate = new Date(2026, 0, 15);

    assert.equal(combineLocalDateAndTime(selectedDate, "25:00"), null);
    assert.equal(combineLocalDateAndTime(selectedDate, ""), null);

    const invalidDate = new Date(Number.NaN);
    assert.equal(combineLocalDateAndTime(invalidDate, "10:30"), null);
  });

  it("handles null and invalid scheduled values", () => {
    assert.equal(parseScheduledAt(null), null);
    assert.equal(parseScheduledAt("not-a-date"), null);
    assert.equal(parseScheduledAt("2026-10-31T23:45:00"), null);
    assert.equal(parseScheduledAt("2026-02-31T23:45:00.000Z"), null);
    assert.equal(
      parseScheduledAt("2026-10-31T23:45:00.000Z")?.toISOString(),
      "2026-10-31T23:45:00.000Z"
    );
  });

  it("formats future, past, and missing schedule countdowns", () => {
    const now = new Date("2026-10-31T20:00:00.000Z");

    assert.equal(
      formatMeetingCountdown("2026-10-31T22:00:00.000Z", now),
      "Starts in 2 hours"
    );
    assert.equal(
      formatMeetingCountdown("2026-10-31T18:00:00.000Z", now),
      "Scheduled 2 hours ago"
    );
    assert.equal(formatMeetingCountdown(null, now), null);
  });
});
