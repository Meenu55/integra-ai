"use client";

import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

import {
  formatMeetingCountdown,
  formatMeetingScheduleDate,
  parseScheduledAt,
} from "../../utils/meeting-schedule";

interface Props {
  scheduledAt: Date | string | null | undefined;
  className?: string;
}

export const MeetingScheduleDisplay = ({ scheduledAt, className }: Props) => {
  const scheduledDate = parseScheduledAt(scheduledAt);
  const scheduledTimestamp = scheduledDate?.getTime();
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const currentTime = Date.now();
    setNow(currentTime);

    if (
      scheduledTimestamp === undefined ||
      scheduledTimestamp <= currentTime
    ) {
      return;
    }

    const intervalId = window.setInterval(() => {
      const nextTime = Date.now();
      setNow(nextTime);
      if (scheduledTimestamp <= nextTime) {
        window.clearInterval(intervalId);
      }
    }, 60_000);

    return () => window.clearInterval(intervalId);
  }, [scheduledTimestamp]);

  if (scheduledAt == null) {
    return (
      <span className={cn("text-sm text-muted-foreground", className)}>
        Not scheduled
      </span>
    );
  }

  if (!scheduledDate) {
    return (
      <span className={cn("text-sm text-muted-foreground", className)}>
        Scheduled time unavailable
      </span>
    );
  }

  const countdown =
    now === null ? null : formatMeetingCountdown(scheduledDate, now);

  return (
    <span className={cn("flex flex-col", className)}>
      <time
        dateTime={scheduledDate.toISOString()}
        className="whitespace-nowrap text-sm"
      >
        {formatMeetingScheduleDate(scheduledDate)}
      </time>
      {countdown && (
        <span className="text-xs text-muted-foreground">{countdown}</span>
      )}
    </span>
  );
};
