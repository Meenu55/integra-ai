import { agentsRouter } from "@/modules/agents/server/procedures";
import { dashboardRouter } from "@/modules/dashboard/server/procedures";
import { meetingsRouter } from "@/modules/meetings/server/procedures";
import { meetingTasksRouter } from "@/modules/meetings/server/task-procedures";

import { createTRPCRouter } from "../init";

export const appRouter = createTRPCRouter({
  agents: agentsRouter,
  dashboard: dashboardRouter,
  meetings: meetingsRouter,
  tasks: meetingTasksRouter,
});

// export type definition of API
export type AppRouter = typeof appRouter;
