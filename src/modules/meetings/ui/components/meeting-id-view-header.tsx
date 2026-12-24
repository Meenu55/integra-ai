import { useState } from "react";
import Link from "next/link";
import {
  ChevronRightIcon,
  TrashIcon,
  PencilIcon,
  MoreVerticalIcon,
  LinkIcon,
  CalendarDaysIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { copyMeetingCallLink } from "../../utils/copy-meeting-link";
import { downloadMeetingIcs } from "../../utils/download-meeting-ics";
import { MeetingScheduleDisplay } from "./meeting-schedule-display";

import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuItem,
  DropdownMenuContent,
} from "@/components/ui/dropdown-menu";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

interface Props {
  meetingId: string;
  meetingName: string;
  agenda: string | null;
  scheduledAt: Date | null;
  onEdit: () => void;
  onRemove: () => void;
}

export const MeetingIdViewHeader = ({
  meetingId,
  meetingName,
  agenda,
  scheduledAt,
  onEdit,
  onRemove,
}: Props) => {
  const [isCopying, setIsCopying] = useState(false);

  const handleCopyLink = async () => {
    if (isCopying) return;
    setIsCopying(true);
    try {
      await copyMeetingCallLink(meetingId);
    } finally {
      setIsCopying(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink asChild className="font-medium text-xl">
                <Link href="/meetings">My Meetings</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="text-foreground text-xl font-medium [&>svg]:size-4">
              <ChevronRightIcon />
            </BreadcrumbSeparator>
            <BreadcrumbItem>
              <BreadcrumbLink asChild className="font-medium text-foreground text-lg">
                <Link href={`/meetings/${meetingId}`}>{meetingName}</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        {scheduledAt && (
          <MeetingScheduleDisplay
            scheduledAt={scheduledAt}
            className="items-start"
          />
        )}
      </div>
      {/* Without modal={false}, the dialog that this dropdown opens cause the website to get unclickable */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
            <Button variant="ghost" aria-label="Meeting actions">
                <MoreVerticalIcon />
            </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
            {scheduledAt && (
              <DropdownMenuItem
                onClick={() =>
                  downloadMeetingIcs(
                    { id: meetingId, name: meetingName, agenda, scheduledAt },
                    window.location.origin
                  )
                }
                className="cursor-pointer"
              >
                <CalendarDaysIcon className="size-4 text-black" />
                Add to Calendar (.ics)
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              onClick={handleCopyLink}
              disabled={isCopying}
              className="cursor-pointer"
            >
                <LinkIcon className="size-4 text-black" /> Copy Link
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onEdit} className="cursor-pointer">
                <PencilIcon className="size-4 text-black" /> Edit
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onRemove} className="cursor-pointer">
                <TrashIcon className="size-4 text-black" /> Delete
            </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
};
