"use client";

import { CalendarDaysIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

import { downloadMeetingIcs } from "../../utils/download-meeting-ics";
import { parseScheduledAt } from "../../utils/meeting-schedule";

interface Props {
  meetingId: string;
  meetingName: string;
  agenda?: string | null;
  scheduledAt: Date | string | null | undefined;
  className?: string;
}

export const AddToCalendarButton = ({
  meetingId,
  meetingName,
  agenda,
  scheduledAt,
  className,
}: Props) => {
  if (!parseScheduledAt(scheduledAt)) return null;

  return (
    <Button
      type="button"
      variant="outline"
      className={className}
      onClick={() =>
        downloadMeetingIcs(
          {
            id: meetingId,
            name: meetingName,
            agenda,
            scheduledAt,
          },
          window.location.origin
        )
      }
    >
      <CalendarDaysIcon className="size-4" />
      Add to Calendar (.ics)
    </Button>
  );
};
