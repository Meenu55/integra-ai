import Link from "next/link";
import { VideoIcon, BanIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";
import { AddToCalendarButton } from "./add-to-calendar-button";
import { MeetingScheduleDisplay } from "./meeting-schedule-display";

interface Props {
  meetingId: string;
  meetingName: string;
  agenda: string | null;
  scheduledAt: Date | null;
  onCancelMeeting: () => void;
  isCancelling: boolean;
}

export const UpcomingState = ({
  meetingId,
  meetingName,
  agenda,
  scheduledAt,
  onCancelMeeting,
  isCancelling,
}: Props) => {
  return (
    <div className="bg-white rounded-lg px-4 py-5 flex flex-col gap-y-8 items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <EmptyState
          image="/upcoming.svg"
          title="Not started yet"
          description="Once you start this meeting, a summary will appear here"
        />
        <MeetingScheduleDisplay
          scheduledAt={scheduledAt}
          className="items-center text-center"
        />
      </div>
      <div className="flex flex-col-reverse lg:flex-row lg:justify-center items-center gap-2 w-full">
        <Button
          variant="secondary"
          className="w-full lg:w-auto"
          onClick={onCancelMeeting}
          disabled={isCancelling}
        >
          <BanIcon /> {isCancelling ? "Cancelling..." : "Cancel meeting"}
        </Button>
        <AddToCalendarButton
          meetingId={meetingId}
          meetingName={meetingName}
          agenda={agenda}
          scheduledAt={scheduledAt}
          className="w-full lg:w-auto"
        />
        <Button disabled={isCancelling} asChild className="w-full lg:w-auto">
          <Link href={`/call/${meetingId}`}>
            <VideoIcon /> Start meeting
          </Link>
        </Button>
      </div>
    </div>
  );
};
