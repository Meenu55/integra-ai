"use client";

import Link from "next/link";
import { format } from "date-fns";
import { ColumnDef } from "@tanstack/react-table";
import {
  CircleCheckIcon,
  CircleXIcon,
  ClockArrowUpIcon,
  ClockFadingIcon,
  CornerDownRightIcon,
  LoaderIcon,
} from "lucide-react";

import { cn, formatDuration } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { GeneratedAvatar } from "@/components/generated-avatar";

import { MeetingGetMany } from "../../types";
import { MeetingScheduleDisplay } from "./meeting-schedule-display";

const statusIconMap = {
  upcoming: ClockArrowUpIcon,
  active: LoaderIcon,
  completed: CircleCheckIcon,
  processing: LoaderIcon,
  cancelled: CircleXIcon,
};

const statusColorMap = {
  upcoming: "bg-yellow-500/20 text-yellow-800 border-yellow-800/5",
  active: "bg-blue-500/20 text-blue-800 border-blue-800/5",
  completed: "bg-emerald-500/20 text-emerald-800 border-emerald-800/5",
  cancelled: "bg-rose-500/20 text-rose-800 border-rose-800/5",
  processing: "bg-gray-300/20 text-gray-800 border-gray-800/5",
};

export const columns: ColumnDef<MeetingGetMany[number]>[] = [
  {
    accessorKey: "name",
    header: "Meeing Name",
    cell: ({ row }) => (
      <div className="flex flex-col gap-y-1">
        <span className="font-semibold capitalize">{row.original.name}</span>
        <div className="flex items-center gap-x-2">
          <div className="flex items-center gap-x-1 min-w-0">
            <CornerDownRightIcon className="size-3 shrink-0 text-muted-foreground" />
            {row.original.agent ? (
              <Link
                href={`/agents/${row.original.agent.id}`}
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-x-2 min-w-0 text-sm text-muted-foreground hover:text-foreground hover:underline transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-sm"
              >
                <span className="max-w-[200px] truncate capitalize">
                  {row.original.agent.name}
                </span>
                <GeneratedAvatar
                  variant="botttsNeutral"
                  seed={row.original.agent.name}
                  className="size-4 shrink-0"
                />
              </Link>
            ) : (
              <span className="text-sm text-muted-foreground">Agent deleted</span>
            )}
          </div>
          <span className="text-sm text-muted-foreground">
            {row.original.scheduledAt ? (
              <MeetingScheduleDisplay
                scheduledAt={row.original.scheduledAt}
                className="text-xs"
              />
            ) : row.original.startedAt ? (
              format(row.original.startedAt, "MMM d")
            ) : (
              ""
            )}
          </span>
        </div>
      </div>
    ),
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => {
      const Icon =
        statusIconMap[row.original.status as keyof typeof statusIconMap];

      return (
        <Badge
          variant="outline"
          className={cn(
            "capitalize [&>svg]:size-4 text-muted-foreground",
            statusColorMap[row.original.status as keyof typeof statusColorMap]
          )}
        >
          <Icon
            className={cn(
              row.original.status === "processing" && "animate-spin"
            )}
          />
          {row.original.status}
        </Badge>
      );
    },
  },
  {
    accessorKey: "duration",
    header: "duration",
    cell: ({ row }) => (
      <Badge variant="outline" className="capitalize [&>svg]:size-4 flex items-center gap-x-2">
        <ClockFadingIcon className="text-blue-700" />
        {row.original.duration ? formatDuration(row.original.duration) : "No duration"}
      </Badge>
    )
  }
];
