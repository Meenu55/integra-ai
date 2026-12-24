import { and, count, desc, eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { agents, meetings } from "@/db/schema";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";

const ACTIVITY_DAYS = 14;

export const dashboardRouter = createTRPCRouter({
  getOverview: protectedProcedure.query(async ({ ctx }) => {
    const userId = ctx.auth.user.id;

    const [
      [meetingTotals],
      [agentTotals],
      activityRows,
      statusRows,
      topAgents,
      recentMeetings,
    ] = await Promise.all([
      db
        .select({
          total: count(),
          activeAndUpcoming: sql<number>`count(*) filter (where ${meetings.status} in ('active', 'upcoming'))`,
          completed: sql<number>`count(*) filter (where ${meetings.status} = 'completed')`,
          durationSeconds: sql<number>`coalesce(sum(extract(epoch from (${meetings.endedAt} - ${meetings.startedAt}))) filter (where ${meetings.startedAt} is not null and ${meetings.endedAt} is not null), 0)`,
        })
        .from(meetings)
        .where(eq(meetings.userId, userId)),
      db
        .select({ total: count() })
        .from(agents)
        .where(eq(agents.userId, userId)),
      db
        .select({
          date: sql<string>`to_char(date_trunc('day', ${meetings.createdAt}), 'YYYY-MM-DD')`,
          total: count(),
        })
        .from(meetings)
        .where(
          and(
            eq(meetings.userId, userId),
            sql`${meetings.createdAt} >= date_trunc('day', now()) - interval '13 days'`
          )
        )
        .groupBy(sql`date_trunc('day', ${meetings.createdAt})`)
        .orderBy(sql`date_trunc('day', ${meetings.createdAt})`),
      db
        .select({
          status: meetings.status,
          total: count(),
        })
        .from(meetings)
        .where(eq(meetings.userId, userId))
        .groupBy(meetings.status),
      db
        .select({
          id: agents.id,
          name: agents.name,
          meetingCount: count(meetings.id),
        })
        .from(agents)
        .leftJoin(
          meetings,
          and(
            eq(meetings.agentId, agents.id),
            eq(meetings.userId, userId)
          )
        )
        .where(eq(agents.userId, userId))
        .groupBy(agents.id, agents.name, agents.createdAt)
        .orderBy(desc(count(meetings.id)), desc(agents.createdAt))
        .limit(5),
      db
        .select({
          id: meetings.id,
          name: meetings.name,
          status: meetings.status,
          createdAt: meetings.createdAt,
          scheduledAt: meetings.scheduledAt,
          agentName: agents.name,
        })
        .from(meetings)
        .innerJoin(agents, eq(meetings.agentId, agents.id))
        .where(eq(meetings.userId, userId))
        .orderBy(
          sql`case when ${meetings.status} in ('upcoming', 'active') then 0 else 1 end`,
          desc(meetings.createdAt),
          desc(meetings.id)
        )
        .limit(5),
    ]);

    const activityByDate = new Map(
      activityRows.map((row) => [row.date, row.total])
    );
    const today = new Date();
    const activity = Array.from({ length: ACTIVITY_DAYS }, (_, index) => {
      const date = new Date(today);
      date.setUTCHours(0, 0, 0, 0);
      date.setUTCDate(date.getUTCDate() - (ACTIVITY_DAYS - index - 1));
      const key = date.toISOString().slice(0, 10);

      return {
        date: key,
        meetings: activityByDate.get(key) ?? 0,
      };
    });

    return {
      metrics: {
        totalMeetings: meetingTotals.total,
        activeAndUpcomingMeetings: Number(meetingTotals.activeAndUpcoming),
        completedMeetings: Number(meetingTotals.completed),
        totalAgents: agentTotals.total,
        totalDurationSeconds: Number(meetingTotals.durationSeconds),
      },
      activity,
      statusDistribution: statusRows.map((row) => ({
        status: row.status,
        total: row.total,
      })),
      topAgents,
      recentMeetings,
    };
  }),
});
