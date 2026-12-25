"use client";

import { toast } from "sonner";
import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { VideoIcon, AudioLinesIcon, ClockFadingIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ColumnDef } from "@tanstack/react-table";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";

import { useTRPC } from "@/trpc/client";

import { Badge } from "@/components/ui/badge";
import { ErrorState } from "@/components/error-state";
import { useConfirm } from "@/hooks/use-confirm";
import { LoadingState } from "@/components/loading-state";
import { GeneratedAvatar } from "@/components/generated-avatar";
import { DataTable } from "@/components/data-table";
import { DataPagination } from "@/components/data-pagination";
import { EmptyState } from "@/components/empty-state";
import { MeetingScheduleDisplay } from "@/modules/meetings/ui/components/meeting-schedule-display";
import { Input } from "@/components/ui/input";
import { formatDuration, formatMeetingDuration } from "@/lib/utils";

import { UpdateAgentDialog } from "../components/update-agent-dialog";
import { AgentIdViewHeader } from "../components/agent-id-view-header";
import { MeetingStatus } from "@/modules/meetings/types";

interface Props {
  agentId: string;
}

const VOICE_LABELS: Record<string, string> = {
  alloy: "Alloy",
  ash: "Ash",
  ballad: "Ballad",
  coral: "Coral",
  echo: "Echo",
  sage: "Sage",
  shimmer: "Shimmer",
  verse: "Verse",
};

export const AgentIdView = ({ agentId }: Props) => {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [updateAgentDialogOpen, setUpdateAgentDialogOpen] = useState(false);
  const [meetingPage, setMeetingPage] = useState(1);
  const [meetingSearchInput, setMeetingSearchInput] = useState("");
  const [meetingSearch, setMeetingSearch] = useState("");
  const [meetingStatus, setMeetingStatus] = useState<MeetingStatus | undefined>();

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setMeetingSearch(meetingSearchInput);
    }, 300);

    return () => window.clearTimeout(timeoutId);
  }, [meetingSearchInput]);

  const { data, isFetching } = useSuspenseQuery(
    trpc.agents.getOne.queryOptions({
      id: agentId,
      page: meetingPage,
      pageSize: 10,
      search: meetingSearch || undefined,
      status: meetingStatus,
    })
  );
  const isMeetingHistoryLoading =
    isFetching || meetingSearchInput !== meetingSearch;

  const meetingColumns = useMemo<ColumnDef<(typeof data.meetings.items)[number]>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Meeting name",
        cell: ({ row }) => (
          <Link
            href={`/meetings/${row.original.id}`}
            onClick={(event) => event.stopPropagation()}
            className="font-medium capitalize underline-offset-4 hover:underline"
          >
            {row.original.name}
          </Link>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <Badge variant="outline" className="capitalize">
            {row.original.status}
          </Badge>
        ),
      },
      {
        accessorKey: "createdAt",
        header: "Date and time",
        cell: ({ row }) => (
          <span className="whitespace-nowrap">
            {row.original.scheduledAt ? (
              <MeetingScheduleDisplay
                scheduledAt={row.original.scheduledAt}
                className="items-start"
              />
            ) : row.original.startedAt ? (
              format(row.original.startedAt, "MMM d, yyyy h:mm a")
            ) : (
              format(row.original.createdAt, "MMM d, yyyy h:mm a")
            )}
          </span>
        ),
      },
      {
        accessorKey: "duration",
        header: "Duration",
        cell: ({ row }) => (
          <Badge variant="outline" className="flex w-fit items-center gap-x-2">
            <ClockFadingIcon className="size-4 text-blue-700" />
            {formatMeetingDuration(row.original.duration)}
          </Badge>
        ),
      },
    ],
    []
  );

  const removeAgent = useMutation(
    trpc.agents.remove.mutationOptions({
      onSuccess: async () => {
        await Promise.all([
          queryClient.invalidateQueries(trpc.agents.getMany.pathFilter()),
          queryClient.invalidateQueries(trpc.dashboard.getOverview.queryOptions()),
          queryClient.invalidateQueries(trpc.meetings.pathFilter()),
        ]);
        router.push("/agents");
      },
      onError: (error) => {
        toast.error(error.message);
      },
    })
  );

  const [RemoveConfirmation, confirmRemove] = useConfirm(
    "Are you sure?",
    `This permanently deletes the agent. We will keep all associated meetings (${data.meetingCount}), including summaries, transcripts, and recordings. Select another agent to start upcoming meetings or use Ask AI. You cannot delete an agent with active or processing meetings.`
  );

  const handleRemoveAgent = async () => {
    const ok = await confirmRemove();
    if (!ok) return;
    await removeAgent.mutateAsync({ id: agentId });
  };

  const voice = data.voice || "alloy";

  return (
    <>
      <RemoveConfirmation />
      <UpdateAgentDialog
        open={updateAgentDialogOpen}
        onOpenChange={setUpdateAgentDialogOpen}
        initialValues={data}
      />
      <div className="flex-1 py-4 px-4 md:px-8 flex flex-col gap-y-4">
        <AgentIdViewHeader
          agentId={agentId}
          agentName={data.name}
          onEdit={() => setUpdateAgentDialogOpen(true)}
          onRemove={handleRemoveAgent}
        />
        <div className="bg-white rounded-lg border">
          <div className="px-4 py-5 gap-y-5 flex flex-col col-span-5">
            <div className="flex items-center gap-x-3">
              <GeneratedAvatar
                variant="botttsNeutral"
                seed={data.name}
                className="size-10"
              />
              <h2 className="text-2xl font-medium">{data.name}</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="flex items-center gap-x-2 [&>svg]:size-4">
                <VideoIcon className="text-blue-700" />
                {data.totalMeetings} {data.totalMeetings === 1 ? "meeting" : "meetings"}
              </Badge>
              <Badge variant="secondary" className="flex items-center gap-2">
                <AudioLinesIcon className="size-4" />
                Voice: {VOICE_LABELS[voice] ?? voice}
              </Badge>
            </div>
            <div className="flex flex-col gap-y-4">
              <p className="text-lg font-medium">Instructions</p>
              <p className="text-neutral-800">{data.instructions}</p>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {[
            ["Total Meetings", data.totalMeetings],
            ["Completed Meetings", data.completedMeetings],
            ["Upcoming Meetings", data.upcomingMeetings],
            ["Cancelled Meetings", data.cancelledMeetings],
            ["Total Call Duration", formatDuration(data.totalCallDuration)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg border bg-white p-4">
              <p className="text-sm text-muted-foreground">{label}</p>
              <p className="mt-2 text-xl font-semibold">{value}</p>
            </div>
          ))}
        </div>
        <section className="rounded-lg border bg-white p-4 md:p-5">
          <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <h3 className="text-lg font-medium">Meeting history</h3>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                className="bg-white sm:w-56"
                placeholder="Filter by name"
                value={meetingSearchInput}
                onChange={(event) => {
                  setMeetingSearchInput(event.target.value);
                  setMeetingPage(1);
                }}
              />
              <select
                className="h-9 rounded-md border border-input bg-white px-3 text-sm"
                value={meetingStatus ?? ""}
                onChange={(event) => {
                  setMeetingStatus((event.target.value || undefined) as MeetingStatus | undefined);
                  setMeetingPage(1);
                }}
                aria-label="Filter meetings by status"
              >
                <option value="">All statuses</option>
                {Object.values(MeetingStatus).map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {isMeetingHistoryLoading ? (
            <div className="flex min-h-32 items-center justify-center text-sm text-muted-foreground">
              Loading meeting history...
            </div>
          ) : data.meetings.items.length > 0 ? (
            <>
              <DataTable
                data={data.meetings.items}
                columns={meetingColumns}
                onRowClick={(meeting) => router.push(`/meetings/${meeting.id}`)}
              />
              <DataPagination
                page={meetingPage}
                totalPages={data.meetings.totalPages}
                onPageChange={setMeetingPage}
              />
            </>
          ) : meetingSearch || meetingStatus ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No meetings match the selected filters.
            </p>
          ) : (
            <EmptyState
              title="No meetings yet"
              description="Meetings associated with this agent will appear here."
            />
          )}
        </section>
      </div>
    </>
  );
};

export const AgentsIdViewLoading = () => {
  return (
    <LoadingState
      title="Loading Agents"
      description="This may take a few seconds"
    />
  );
};
export const AgentsIdViewError = () => {
  return (
    <ErrorState
      title="Error Loading Agents"
      description="Something went wrong"
    />
  );
};
