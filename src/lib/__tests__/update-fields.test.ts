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

test("only upcoming meetings permit agent changes; metadata edits remain allowed", () => {
  for (const status of ["active", "processing", "completed", "cancelled"]) {
    assert.throws(() => assertAgentChangeAllowed(true, status), (error: unknown) => error instanceof TRPCError && error.code === "BAD_REQUEST");
    assert.doesNotThrow(() => assertAgentChangeAllowed(false, status));
  }
  assert.doesNotThrow(() => assertAgentChangeAllowed(true, "upcoming"));
});
