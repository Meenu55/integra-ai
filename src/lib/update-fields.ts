import { TRPCError } from "@trpc/server";

export function agentUpdateFields<T extends { name: string; instructions: string; voice: string }>(input: T, now = new Date()) {
  return { name: input.name, instructions: input.instructions, voice: input.voice as T["voice"], updatedAt: now };
}

export function meetingUpdateFields(
  input: {
    name: string;
    agentId: string;
    agenda?: string | null;
    scheduledAt?: string | null;
  },
  agentChanged: boolean,
  now = new Date()
) {
  return {
    name: input.name,
    ...(agentChanged ? { agentId: input.agentId } : {}),
    ...(input.agenda === undefined
      ? {}
      : { agenda: input.agenda?.trim() ? input.agenda : null }),
    ...(input.scheduledAt === undefined
      ? {}
      : {
          scheduledAt: input.scheduledAt
            ? new Date(input.scheduledAt)
            : null,
        }),
    updatedAt: now,
  };
}

export function assertAgentChangeAllowed(agentChanged: boolean, status: string) {
  if (agentChanged && status !== "upcoming") {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Cannot change the agent of a meeting that is not upcoming.",
    });
  }
}
