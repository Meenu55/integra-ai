import { z } from "zod";

import { hasValidIsoCalendarDate } from "./utils/meeting-schedule";

export const meetingsInsertSchema = z.object({
  name: z.string().min(1, { message: "Name is required" }),
  agentId: z.string().min(1, { message: "Agent is required" }),
  agenda: z
    .string()
    .max(4_000, { message: "Agenda must be 4,000 characters or fewer" })
    .nullable()
    .optional(),
  scheduledAt: z
    .string()
    .datetime({ offset: true })
    .refine(hasValidIsoCalendarDate, {
      message: "Scheduled time must be a valid date and time",
    })
    .nullable()
    .optional(),
});

export const meetingsUpdateSchema = meetingsInsertSchema.extend({
  id: z.string().min(1, { message: "Id is required" }),
});
