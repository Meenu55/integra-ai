import { describe, it } from "node:test";
import assert from "node:assert";

import { meetingsInsertSchema, meetingsUpdateSchema } from "../schemas";

describe("meeting agenda validation", () => {
  const meeting = { name: "Planning meeting", agentId: "agent-123" };

  it("accepts omitted and null agendas for existing clients", () => {
    assert.strictEqual(meetingsInsertSchema.safeParse(meeting).success, true);
    assert.strictEqual(
      meetingsInsertSchema.safeParse({ ...meeting, agenda: null }).success,
      true
    );
    assert.strictEqual(
      meetingsUpdateSchema.safeParse({ ...meeting, id: "meeting-123" }).success,
      true
    );
  });

  it("accepts agendas up to 4,000 characters for create and update", () => {
    const agenda = "a".repeat(4_000);

    assert.strictEqual(
      meetingsInsertSchema.safeParse({ ...meeting, agenda }).success,
      true
    );
    assert.strictEqual(
      meetingsUpdateSchema.safeParse({
        ...meeting,
        id: "meeting-123",
        agenda,
      }).success,
      true
    );
  });

  it("rejects agendas longer than 4,000 characters for create and update", () => {
    const agenda = "a".repeat(4_001);

    assert.strictEqual(
      meetingsInsertSchema.safeParse({ ...meeting, agenda }).success,
      false
    );
    assert.strictEqual(
      meetingsUpdateSchema.safeParse({
        ...meeting,
        id: "meeting-123",
        agenda,
      }).success,
      false
    );
  });
});

describe("meeting scheduled time validation", () => {
  const meeting = { name: "Planning meeting", agentId: "agent-123" };

  it("accepts omitted and null scheduled times for backward compatibility", () => {
    assert.strictEqual(meetingsInsertSchema.safeParse(meeting).success, true);
    assert.strictEqual(
      meetingsInsertSchema.safeParse({ ...meeting, scheduledAt: null }).success,
      true
    );
    assert.strictEqual(
      meetingsUpdateSchema.safeParse({
        ...meeting,
        id: "meeting-123",
        scheduledAt: null,
      }).success,
      true
    );
    assert.strictEqual(
      meetingsUpdateSchema.safeParse({ ...meeting, id: "meeting-123" }).success,
      true
    );
  });

  it("accepts ISO timestamps and rejects invalid scheduled times", () => {
    assert.strictEqual(
      meetingsInsertSchema.safeParse({
        ...meeting,
        scheduledAt: "2026-10-31T23:45:00.000Z",
      }).success,
      true
    );
    assert.strictEqual(
      meetingsInsertSchema.safeParse({
        ...meeting,
        scheduledAt: "2026-10-31T23:45:00+05:30",
      }).success,
      true
    );
    assert.strictEqual(
      meetingsUpdateSchema.safeParse({
        ...meeting,
        id: "meeting-123",
        scheduledAt: "not-a-date",
      }).success,
      false
    );
    assert.strictEqual(
      meetingsInsertSchema.safeParse({
        ...meeting,
        scheduledAt: "2026-02-31T23:45:00.000Z",
      }).success,
      false
    );
    assert.strictEqual(
      meetingsInsertSchema.safeParse({
        ...meeting,
        scheduledAt: "0000-01-01T23:45:00.000Z",
      }).success,
      false
    );
  });
});
