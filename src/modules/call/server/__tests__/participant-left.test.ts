import { describe, it } from "node:test";
import assert from "node:assert";

import { shouldEndCallAfterParticipantLeft } from "../participant-left";

const AGENT_ID = "agent-1";

const participant = (userId: string, sessionId: string) => ({
  user_session_id: sessionId,
  user: { id: userId },
});

describe("shouldEndCallAfterParticipantLeft", () => {
  it("keeps the call when other people are still in it", () => {
    const result = shouldEndCallAfterParticipantLeft({
      participants: [
        participant("host", "s-host"),
        participant("guest-2", "s-guest-2"),
        participant(AGENT_ID, "s-agent"),
      ],
      leftUserSessionId: "s-guest-1",
      agentUserId: AGENT_ID,
    });

    assert.strictEqual(result, false);
  });

  it("ignores the leaving session if Stream still lists it", () => {
    const result = shouldEndCallAfterParticipantLeft({
      participants: [
        participant("guest-1", "s-guest-1"),
        participant("host", "s-host"),
        participant(AGENT_ID, "s-agent"),
      ],
      leftUserSessionId: "s-guest-1",
      agentUserId: AGENT_ID,
    });

    assert.strictEqual(result, false);
  });

  it("ends the call when only the AI agent is left", () => {
    const result = shouldEndCallAfterParticipantLeft({
      participants: [
        participant("host", "s-host"),
        participant(AGENT_ID, "s-agent"),
      ],
      leftUserSessionId: "s-host",
      agentUserId: AGENT_ID,
    });

    assert.strictEqual(result, true);
  });

  it("ends the call when nobody is left", () => {
    assert.strictEqual(
      shouldEndCallAfterParticipantLeft({
        participants: [],
        leftUserSessionId: "s-host",
        agentUserId: AGENT_ID,
      }),
      true
    );
    assert.strictEqual(
      shouldEndCallAfterParticipantLeft({
        participants: undefined,
        leftUserSessionId: "s-host",
        agentUserId: AGENT_ID,
      }),
      true
    );
  });

  it("keeps the call when the same user is still in it from another tab", () => {
    const result = shouldEndCallAfterParticipantLeft({
      participants: [
        participant("host", "s-host-tab-2"),
        participant(AGENT_ID, "s-agent"),
      ],
      leftUserSessionId: "s-host-tab-1",
      agentUserId: AGENT_ID,
    });

    assert.strictEqual(result, false);
  });

  it("counts every remaining participant as human when the agent is unknown", () => {
    const result = shouldEndCallAfterParticipantLeft({
      participants: [participant(AGENT_ID, "s-agent")],
      leftUserSessionId: "s-host",
      agentUserId: undefined,
    });

    assert.strictEqual(result, false);
  });
});
