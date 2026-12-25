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

export const meetingsGetManySchema = z
  .object({
    page: z.number().default(DEFAULT_PAGE),
    pageSize: z
      .number()
      .min(MIN_PAGE_SIZE)
      .max(MAX_PAGE_SIZE)
      .default(DEFAULT_PAGE_SIZE),
    search: z.string().nullish(),
    agentId: z.string().nullish(),
    status: z
      .enum([
        MeetingStatus.Upcoming,
        MeetingStatus.Active,
        MeetingStatus.Completed,
        MeetingStatus.Processing,
        MeetingStatus.Cancelled,
      ])
      .nullish(),
    from: z.union([z.string().datetime(), z.literal("")]).nullish(),
    to: z.union([z.string().datetime(), z.literal("")]).nullish(),
  })
  .refine(({ from, to }) => !isReversedDateRange(from, to), {
    message: REVERSED_DATE_RANGE_MESSAGE,
    path: ["from"],
  });
