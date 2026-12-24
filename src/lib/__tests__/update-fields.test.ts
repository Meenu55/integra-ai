import assert from "node:assert/strict";
import test from "node:test";
import { TRPCError } from "@trpc/server";
import { agentUpdateFields, meetingUpdateFields, assertAgentChangeAllowed } from "../update-fields";

const now = new Date("2026-01-01T00:00:00Z");

test("agent updates only allow editable fields and refresh timestamp", () => {
  const input = { id: "agent", userId: "owner", name: "New", instructions: "Help", voice: "alloy", updatedAt: new Date(0) };
  assert.deepEqual(agentUpdateFields(input, now), { name: "New", instructions: "Help", voice: "alloy", updatedAt: now });
});

test("meeting updates omit immutable fields and unchanged agent", () => {
  const input = { id: "meeting", status: "completed", userId: "owner", name: "New", agentId: "agent", agenda: "  ", updatedAt: new Date(0) };
  assert.deepEqual(meetingUpdateFields(input, false, now), { name: "New", agenda: null, updatedAt: now });
  assert.deepEqual(meetingUpdateFields(input, true, now), { name: "New", agentId: "agent", agenda: null, updatedAt: now });
  assert.deepEqual(meetingUpdateFields({ name: "New", agentId: "agent" }, false, now), { name: "New", updatedAt: now });
  assert.equal(meetingUpdateFields({ name: "New", agentId: "agent", agenda: "Topic" }, false, now).agenda, "Topic");
});

test("meeting updates persist scheduled instants and can clear them", () => {
  const scheduledAt = "2026-10-31T23:45:00.000Z";

  assert.deepEqual(
    meetingUpdateFields(
      { name: "New", agentId: "agent", scheduledAt },
      false,
      now
    ),
    { name: "New", scheduledAt: new Date(scheduledAt), updatedAt: now }
  );
  assert.deepEqual(
    meetingUpdateFields(
      { name: "New", agentId: "agent", scheduledAt: null },
      false,
      now
    ),
    { name: "New", scheduledAt: null, updatedAt: now }
  );
  assert.equal(
    "scheduledAt" in meetingUpdateFields(
      { name: "New", agentId: "agent" },
      false,
      now
    ),
    false
  );
});

test("only upcoming meetings permit agent changes; metadata edits remain allowed", () => {
  for (const status of ["active", "processing", "completed", "cancelled"]) {
    assert.throws(() => assertAgentChangeAllowed(true, status), (error: unknown) => error instanceof TRPCError && error.code === "BAD_REQUEST");
    assert.doesNotThrow(() => assertAgentChangeAllowed(false, status));
  }
  assert.doesNotThrow(() => assertAgentChangeAllowed(true, "upcoming"));
});
