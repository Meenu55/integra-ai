import { nanoid } from "nanoid";
import { assertAgentChangeAllowed, meetingUpdateFields } from "@/lib/update-fields";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  getTableColumns,
  gte,
  ilike,
  lte,
  inArray,
  sql,
} from "drizzle-orm";

import { db } from "@/db";
import { agents, meetingDecisionItems, meetings, user } from "@/db/schema";
import { streamVideo } from "@/lib/stream-video";
import { generateAvatarUri } from "@/lib/avatar";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";

import { MeetingStatus, StreamTranscriptItem } from "../types";
import {
  meetingsGetManySchema,
  meetingsInsertSchema,
  meetingsUpdateSchema,
} from "../schemas";
import { streamChat } from "@/lib/stream-chat";
import { fetchTranscriptText, parseTranscript, TranscriptError } from "./fetch-transcript";
import { withRegularStreamRole } from "./stream-user";
import { toTranscriptTRPCError } from "./transcript-trpc-error";
import { inngest } from "@/inngest/client";
import { SUMMARY_FAILURE_MESSAGE } from "@/inngest/functions";
import {
  buildDecisionItemUpdate,
  DECISION_ITEM_STATUSES,
  DECISION_ITEM_TYPES,
} from "./decision-items";

const decisionItemSelection = {
  ...getTableColumns(meetingDecisionItems),
  owner: {
    id: user.id,
    name: user.name,
    email: user.email,
    image: user.image,
  },
};

const isUniqueViolation = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  (error as { code?: unknown }).code === "23505";

export const meetingsRouter = createTRPCRouter({
  retrySummaryProcessing: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const [meeting] = await db
        .select()
        .from(meetings)
        .where(
          and(eq(meetings.id, input.id), eq(meetings.userId, ctx.auth.user.id))
        );

      if (!meeting) throw new TRPCError({ code: "NOT_FOUND", message: "Meeting not found" });
      if (meeting.status === "completed") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "This meeting is already completed" });
      }
      if (meeting.status === "processing") {
        throw new TRPCError({ code: "CONFLICT", message: "Summary processing is already in progress" });
      }
      if (meeting.summary !== SUMMARY_FAILURE_MESSAGE || !meeting.transcriptUrl) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "This meeting cannot be retried" });
      }

      const [claimedMeeting] = await db
        .update(meetings)
        .set({ status: "processing", summary: null })
        .where(
          and(
            eq(meetings.id, input.id),
            eq(meetings.userId, ctx.auth.user.id),
            eq(meetings.status, "cancelled"),
            eq(meetings.summary, SUMMARY_FAILURE_MESSAGE)
          )
        )
        .returning();

      if (!claimedMeeting) {
        throw new TRPCError({ code: "CONFLICT", message: "Summary processing is already in progress" });
      }

      try {
        await inngest.send({
          name: "meetings/processing",
          data: { meetingId: claimedMeeting.id, transcriptUrl: claimedMeeting.transcriptUrl },
        });
      } catch (error) {
        await db
          .update(meetings)
          .set({ status: "cancelled", summary: SUMMARY_FAILURE_MESSAGE })
          .where(and(eq(meetings.id, claimedMeeting.id), eq(meetings.status, "processing")));
        console.error("Failed to dispatch meeting summary retry", { meetingId: claimedMeeting.id, error });
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Unable to retry summary processing" });
      }

      return { status: "processing" as const };
    }),
  generateChatToken: protectedProcedure.mutation(async ({ ctx }) => {
    const token = streamChat.createToken(ctx.auth.user.id);
    await streamChat.upsertUser(
      withRegularStreamRole({ id: ctx.auth.user.id })
    );
    return token;
  }),
  getTranscript: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ input, ctx }) => {
      const [existingMeeting] = await db
        .select()
        .from(meetings)
        .where(
          and(eq(meetings.id, input.id), eq(meetings.userId, ctx.auth.user.id))
        );

      if (!existingMeeting) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Meeting not found",
        });
      }

      if (!existingMeeting.transcriptUrl) {
        return [];
      }

      let transcript: StreamTranscriptItem[];
      try {
        transcript = parseTranscript(
          await fetchTranscriptText(existingMeeting.transcriptUrl, {
            timeoutMs: 10_000,
          })
        );
      } catch (error) {
        // An empty file means nobody spoke, which the UI already handles.
        if (error instanceof TranscriptError && error.code === "EMPTY") {
          return [];
        }
        throw toTranscriptTRPCError(error);
      }

      const speakerIds = [
        ...new Set(transcript.map((item) => item.speaker_id)),
      ];

      const userSpeakers = await db
        .select()
        .from(user)
        .where(inArray(user.id, speakerIds))
        .then((users) =>
          users.map((user) => ({
            ...user,
            image:
              user.image ??
              generateAvatarUri({ seed: user.name, variant: "initials" }),
          }))
        );

      const agentSpeakers = await db
        .select()
        .from(agents)
        .where(inArray(agents.id, speakerIds))
        .then((agents) =>
          agents.map((agent) => ({
            ...agent,
            image: generateAvatarUri({
              seed: agent.name,
              variant: "botttsNeutral",
            }),
          }))
        );

      const speakers = [...userSpeakers, ...agentSpeakers];

      const transcriptWithSpeakers = transcript.map((item) => {
        const speaker = speakers.find(
          (speaker) => speaker.id === item.speaker_id
        );

        if (!speaker) {
          return {
            ...item,
            user: {
              name: "Unknown",
              image: generateAvatarUri({
                seed: "Unknown",
                variant: "initials",
              }),
            },
          };
        }

        return {
          ...item,
          user: {
            name: speaker.name,
            image: speaker.image,
          },
        };
      });

      return transcriptWithSpeakers;
    }),
  getDecisionItems: protectedProcedure
    .input(
      z.object({
        meetingId: z.string().min(1),
        type: z.enum(DECISION_ITEM_TYPES).nullish(),
        status: z.enum(DECISION_ITEM_STATUSES).nullish(),
      })
    )
    .query(async ({ ctx, input }) => {
      const [existingMeeting] = await db
        .select({ id: meetings.id })
        .from(meetings)
        .where(
          and(
            eq(meetings.id, input.meetingId),
            eq(meetings.userId, ctx.auth.user.id)
          )
        );

      if (!existingMeeting) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Meeting not found" });
      }

      return db
        .select(decisionItemSelection)
        .from(meetingDecisionItems)
        .leftJoin(user, eq(meetingDecisionItems.ownerUserId, user.id))
        .where(
          and(
            eq(meetingDecisionItems.meetingId, input.meetingId),
            eq(meetingDecisionItems.userId, ctx.auth.user.id),
            input.type ? eq(meetingDecisionItems.type, input.type) : undefined,
            input.status
              ? eq(meetingDecisionItems.status, input.status)
              : undefined
          )
        )
        .orderBy(
          desc(meetingDecisionItems.createdAt),
          desc(meetingDecisionItems.id)
        );
    }),
  getOpenDecisionItems: protectedProcedure
    .input(
      z.object({
        type: z.enum(DECISION_ITEM_TYPES).nullish(),
        status: z.enum(DECISION_ITEM_STATUSES).nullish(),
      })
    )
    .query(async ({ ctx, input }) => {
      // Account-wide register: by default everything still needing review
      // or an answer (suggested and open), across all of the user's meetings.
      return db
        .select({
          ...decisionItemSelection,
          meetingName: meetings.name,
        })
        .from(meetingDecisionItems)
        .innerJoin(meetings, eq(meetingDecisionItems.meetingId, meetings.id))
        .leftJoin(user, eq(meetingDecisionItems.ownerUserId, user.id))
        .where(
          and(
            eq(meetingDecisionItems.userId, ctx.auth.user.id),
            eq(meetings.userId, ctx.auth.user.id),
            input.type ? eq(meetingDecisionItems.type, input.type) : undefined,
            input.status
              ? eq(meetingDecisionItems.status, input.status)
              : inArray(meetingDecisionItems.status, ["suggested", "open"])
          )
        )
        .orderBy(
          desc(meetingDecisionItems.createdAt),
          desc(meetingDecisionItems.id)
        )
        .limit(200);
    }),
  updateDecisionItem: protectedProcedure
    .input(
      z.object({
        id: z.string().min(1),
        type: z.enum(DECISION_ITEM_TYPES).optional(),
        text: z.string().trim().min(1).max(500).optional(),
        status: z.enum(DECISION_ITEM_STATUSES).optional(),
        ownerName: z.string().trim().max(120).nullable().optional(),
        // Only the signed-in user can be linked manually; extraction links
        // other workspace members who took part in the meeting.
        assignToMe: z.boolean().optional(),
        clearOwner: z.boolean().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const [existingItem] = await db
        .select()
        .from(meetingDecisionItems)
        .where(
          and(
            eq(meetingDecisionItems.id, input.id),
            eq(meetingDecisionItems.userId, ctx.auth.user.id)
          )
        );

      if (!existingItem) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Decision item not found",
        });
      }

      const fields = buildDecisionItemUpdate(existingItem, {
        type: input.type,
        text: input.text,
        status: input.status,
        ownerName: input.clearOwner
          ? null
          : input.assignToMe
            ? ctx.auth.user.name
            : input.ownerName,
        ownerUserId: input.clearOwner
          ? null
          : input.assignToMe
            ? ctx.auth.user.id
            : undefined,
      });

      try {
        const [updatedItem] = await db
          .update(meetingDecisionItems)
          .set(fields)
          .where(
            and(
              eq(meetingDecisionItems.id, input.id),
              eq(meetingDecisionItems.userId, ctx.auth.user.id)
            )
          )
          .returning();

        if (!updatedItem) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Decision item not found",
          });
        }
        return updatedItem;
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new TRPCError({
            code: "CONFLICT",
            message: "Another item with the same text already exists in this meeting",
          });
        }
        throw error;
      }
    }),
  resolveDecisionItem: protectedProcedure
    .input(z.object({ id: z.string().min(1), resolved: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const [existingItem] = await db
        .select()
        .from(meetingDecisionItems)
        .where(
          and(
            eq(meetingDecisionItems.id, input.id),
            eq(meetingDecisionItems.userId, ctx.auth.user.id)
          )
        );

      if (!existingItem) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Decision item not found",
        });
      }

      const [updatedItem] = await db
        .update(meetingDecisionItems)
        .set(
          buildDecisionItemUpdate(existingItem, {
            status: input.resolved ? "resolved" : "open",
          })
        )
        .where(
          and(
            eq(meetingDecisionItems.id, input.id),
            eq(meetingDecisionItems.userId, ctx.auth.user.id)
          )
        )
        .returning();

      if (!updatedItem) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Decision item not found",
        });
      }
      return updatedItem;
    }),
  removeDecisionItem: protectedProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const [removedItem] = await db
        .delete(meetingDecisionItems)
        .where(
          and(
            eq(meetingDecisionItems.id, input.id),
            eq(meetingDecisionItems.userId, ctx.auth.user.id)
          )
        )
        .returning();

      if (!removedItem) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Decision item not found",
        });
      }
      return removedItem;
    }),
  generateToken: protectedProcedure.mutation(async ({ ctx }) => {
    await streamVideo.upsertUsers([
      withRegularStreamRole({
        id: ctx.auth.user.id,
        name: ctx.auth.user.name,
        image:
          ctx.auth.user.image ??
          generateAvatarUri({ seed: ctx.auth.user.name, variant: "initials" }),
      }),
    ]);

    const expirationTime = Math.floor(Date.now() / 1000) + 3600; // 1 Hour
    const issuedAt = Math.floor(Date.now() / 1000) - 60;

    const token = streamVideo.generateUserToken({
      user_id: ctx.auth.user.id,
      exp: expirationTime,
      validity_in_seconds: issuedAt,
    });

    return token;
  }),
  cancel: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const [existingMeeting] = await db
        .select({ id: meetings.id, status: meetings.status })
        .from(meetings)
        .where(
          and(eq(meetings.id, input.id), eq(meetings.userId, ctx.auth.user.id))
        );

      if (!existingMeeting) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Meeting not found",
        });
      }

      if (existingMeeting.status !== "upcoming") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            existingMeeting.status === "cancelled"
              ? "This meeting has already been cancelled"
              : `This meeting cannot be cancelled because its status is "${existingMeeting.status}"`,
        });
      }

      // Include the current status in the update condition so concurrent
      // starts or cancellations cannot overwrite a newer meeting state.
      const [cancelledMeeting] = await db
        .update(meetings)
        .set({ status: "cancelled" })
        .where(
          and(
            eq(meetings.id, input.id),
            eq(meetings.userId, ctx.auth.user.id),
            eq(meetings.status, "upcoming")
          )
        )
        .returning();

      if (!cancelledMeeting) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "This meeting is no longer upcoming. Refresh and try again.",
        });
      }

      return cancelledMeeting;
    }),
  remove: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const [removedMeeting] = await db
        .delete(meetings)
        .where(
          and(eq(meetings.id, input.id), eq(meetings.userId, ctx.auth.user.id))
        )
        .returning();

      if (!removedMeeting) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Meeting not found",
        });
      }
      return removedMeeting;
    }),
  update: protectedProcedure
    .input(meetingsUpdateSchema)
    .mutation(async ({ ctx, input }) => {
      const [existingMeeting] = await db
        .select({ id: meetings.id, agentId: meetings.agentId, status: meetings.status })
        .from(meetings)
        .where(
          and(eq(meetings.id, input.id), eq(meetings.userId, ctx.auth.user.id))
        );

      if (!existingMeeting) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Meeting not found",
        });
      }

      const agentChanged = input.agentId !== existingMeeting.agentId;
      assertAgentChangeAllowed(agentChanged, existingMeeting.status);
      if (agentChanged) {
        const [ownedAgent] = await db
          .select({ id: agents.id })
          .from(agents)
          .where(
            and(
              eq(agents.id, input.agentId),
              eq(agents.userId, ctx.auth.user.id)
            )
          );

        if (!ownedAgent) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Agent not found",
          });
        }
      }

      const [updatedMeeting] = await db
        .update(meetings)
        .set(meetingUpdateFields(input, agentChanged))
        .where(
          and(
            eq(meetings.id, input.id),
            eq(meetings.userId, ctx.auth.user.id),
            // Recheck status at write time to guard concurrent lifecycle transitions.
            agentChanged ? eq(meetings.status, MeetingStatus.Upcoming) : undefined,
            agentChanged
              ? exists(
                  db
                    .select({ id: agents.id })
                    .from(agents)
                    .where(
                      and(
                        eq(agents.id, input.agentId),
                        eq(agents.userId, ctx.auth.user.id)
                      )
                    )
                )
              : undefined
          )
        )
        .returning();

      if (!updatedMeeting) {
        const [currentMeeting] = await db
          .select({ status: meetings.status })
          .from(meetings)
          .where(
            and(eq(meetings.id, input.id), eq(meetings.userId, ctx.auth.user.id))
          );

        if (!currentMeeting) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Meeting not found" });
        }
        assertAgentChangeAllowed(agentChanged, currentMeeting.status);
        throw new TRPCError({
          code: "NOT_FOUND",
          message: agentChanged ? "Agent not found" : "Meeting not found",
        });
      }
      return updatedMeeting;
    }),
  create: protectedProcedure
    .input(meetingsInsertSchema)
    .mutation(async ({ input, ctx }) => {
      const [existingAgent] = await db
        .select({ id: agents.id, name: agents.name })
        .from(agents)
        .where(
          and(
            eq(agents.id, input.agentId),
            eq(agents.userId, ctx.auth.user.id)
          )
        );

      if (!existingAgent) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Agent not found",
        });
      }

      // Insert from the owned agent row to make the ownership check atomic with
      // meeting creation. A concurrent agent deletion therefore cannot pass
      // validation and still create a meeting.
      const [createdMeeting] = await db
        .insert(meetings)
        .select(
          db
            .select({
              name: sql<string>`${input.name}`.as("name"),
              userId: sql<string>`${ctx.auth.user.id}`.as("user_id"),
              agentId: agents.id,
              agenda: sql<string | null>`${input.agenda?.trim() ? input.agenda : null}::text`.as(
                "agenda"
              ),
              scheduledAt: sql<Date | null>`${input.scheduledAt ?? null}::timestamptz`.as(
                "scheduled_at"
              ),
            })
            .from(agents)
            .where(
              and(
                eq(agents.id, input.agentId),
                eq(agents.userId, ctx.auth.user.id)
              )
            )
        )
        .returning();

      if (!createdMeeting) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Agent not found",
        });
      }

      const call = streamVideo.video.call("default", createdMeeting.id);
      await call.create({
        data: {
          created_by_id: ctx.auth.user.id,
          custom: {
            meetingId,
            meetingName: input.name,
          },
          settings_override: {
            transcription: {
              language: "en",
              mode: "auto-on",
              closed_caption_mode: "auto-on",
            },
            recording: {
              mode: "auto-on",
              quality: "1080p",
            },
          },
        },
      });

      // Only publish the meeting after Stream has both the call and its agent.
      try {
        await streamVideo.upsertUsers([
          {
            id: existingAgent.id,
            name: existingAgent.name,
            role: "user",
            image: generateAvatarUri({
              seed: existingAgent.name,
              variant: "botttsNeutral",
            }),
          },
        ]);

        // Recheck ownership atomically after the network calls. Drizzle requires
        // insert-select fields to match the table's complete column order.
        const [createdMeeting] = await db
          .insert(meetings)
          .select(
            db.select({
              id: sql<string>`${meetingId}::text`.as("id"),
              name: sql<string>`${input.name}::text`.as("name"),
              agenda: sql<string | null>`${input.agenda?.trim() ? input.agenda : null}::text`.as("agenda"),
              userId: agents.userId,
              agentId: agents.id,
              status: sql`'upcoming'::meeting_status`.as("status"),
              startedAt: sql`null::timestamp`.as("started_at"),
              endedAt: sql`null::timestamp`.as("ended_at"),
              transcriptUrl: sql`null::text`.as("transcript_url"),
              recordingUrl: sql`null::text`.as("recording_url"),
              summary: sql`null::text`.as("summary"),
              createdAt: sql`now()`.as("created_at"),
              updatedAt: sql`now()`.as("updated_at"),
            })
            .from(agents)
            .where(and(
              eq(agents.id, input.agentId),
              eq(agents.userId, ctx.auth.user.id)
            ))
          )
          .returning();

        if (!createdMeeting) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Agent not found" });
        }
        return createdMeeting;
      } catch (error) {
        try {
          await call.delete();
        } catch (cleanupError) {
          console.error("Failed to clean up Stream call", { meetingId, cleanupError });
        }
        throw error;
      }
    }),
  getOne: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ input, ctx }) => {
      const [existingMeeting] = await db
        .select({
          ...getTableColumns(meetings),
          agent: agents,
          duration: sql<number>`EXTRACT(EPOCH FROM (ended_at - started_at))`.as(
            "duration"
          ),
        })
        .from(meetings)
        .innerJoin(agents, eq(meetings.agentId, agents.id))
        .where(
          and(eq(meetings.id, input.id), eq(meetings.userId, ctx.auth.user.id))
        );

      if (!existingMeeting) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Meeting not found",
        });
      }

      return existingMeeting;
    }),

  getMany: protectedProcedure
    .input(meetingsGetManySchema)
    .query(async ({ ctx, input }) => {
      const { search, page, pageSize, status, agentId, from, to } = input;

      const conditions = and(
        eq(meetings.userId, ctx.auth.user.id),
        search ? ilike(meetings.name, `%${search}%`) : undefined,
        status ? eq(meetings.status, status) : undefined,
        agentId ? eq(meetings.agentId, agentId) : undefined,
        from ? gte(meetings.createdAt, new Date(from)) : undefined,
        to ? lte(meetings.createdAt, new Date(to)) : undefined
      );

      const data = await db
        .select({
          ...getTableColumns(meetings),
          agent: agents,
          duration: sql<number>`EXTRACT(EPOCH FROM (ended_at - started_at))`.as(
            "duration"
          ),
        })
        .from(meetings)
        .innerJoin(agents, eq(meetings.agentId, agents.id))
        .where(conditions)
        .orderBy(
          sql`case when ${meetings.status} = 'upcoming' then 0 else 1 end`,
          sql`case when ${meetings.status} = 'upcoming' and ${meetings.scheduledAt} is null then 1 else 0 end`,
          asc(
            sql`case when ${meetings.status} = 'upcoming' then ${meetings.scheduledAt} end`
          ),
          desc(meetings.createdAt),
          desc(meetings.id)
        )
        .limit(pageSize)
        .offset((page - 1) * pageSize);

      const [total] = await db
        .select({ count: count() })
        .from(meetings)
        .innerJoin(agents, eq(meetings.agentId, agents.id))
        .where(conditions);

      const totalPages = Math.ceil(total.count / pageSize);
      return {
        items: data,
        total: total.count,
        totalPages,
      };
    }),
});
