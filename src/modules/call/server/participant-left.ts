import type { CallParticipantResponse } from "@stream-io/node-sdk";

type SessionParticipant = Pick<CallParticipantResponse, "user_session_id"> & {
  user: { id: string };
};

interface ShouldEndCallInput {
  /** Participants Stream still lists in the call session. */
  participants: SessionParticipant[] | undefined;
  /** Session id of the participant who just left. */
  leftUserSessionId: string;
  /** User id of the meeting's AI agent, if known. */
  agentUserId?: string | null;
}

/**
 * A participant leaving only ends the call when no human is left in it.
 * The AI agent stays connected on its own, so it does not count: once the
 * last human leaves, the call is ended so the agent does not keep it open.
 *
 * The session list can still include the participant who just left, so that
 * session is skipped by its id (not by user id, because the same user can
 * have another tab still in the call).
 */
export function shouldEndCallAfterParticipantLeft({
  participants,
  leftUserSessionId,
  agentUserId,
}: ShouldEndCallInput): boolean {
  const humansLeft = (participants ?? []).filter(
    (participant) =>
      participant.user_session_id !== leftUserSessionId &&
      participant.user.id !== agentUserId
  );

  return humansLeft.length === 0;
}
