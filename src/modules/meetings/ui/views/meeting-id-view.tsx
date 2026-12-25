"use client";

import { toast } from "sonner";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";

import { useTRPC } from "@/trpc/client";
import { useConfirm } from "@/hooks/use-confirm";
import { ErrorState } from "@/components/error-state";
import { LoadingState } from "@/components/loading-state";

import { MeetingIdViewHeader } from "../components/meeting-id-view-header";
import { MeetingAgenda } from "../components/meeting-agenda";
import { MeetingTasksBoard } from "../components/meeting-tasks-board";
import { UpdateMeetingDialog } from "../components/update-meeting-dialog";
import { UpcomingState } from "../components/upcoming-state";
import { ActiveState } from "../components/active-state";
import { CancelledState } from "../components/cancelled-state";
import { ProcessingState } from "../components/processing-state";
import { CompletedState } from "../components/completed-state";

interface Props {
  meetingId: string;
}

export const MeetingIdView = ({ meetingId }: Props) => {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [updateMeetingDialogOpen, setUpdateMeetingDialogOpen] = useState(false);

  const [RemoveMeetingConfirmation, confirmRemove] = useConfirm(
    "Are you sure?",
    "The following action will remove this meeting"
  );

  const [CancelConfirmation, confirmCancel] = useConfirm(
    "Cancel meeting?",
    "Are you sure you want to cancel this upcoming meeting?"
  );

  const { data } = useSuspenseQuery(
    trpc.meetings.getOne.queryOptions({ id: meetingId })
  );

  const removeMeeting = useMutation(
    trpc.meetings.remove.mutationOptions({
      onSuccess: async () => {
        await Promise.all([
          queryClient.invalidateQueries(trpc.meetings.getMany.queryOptions({})),
          queryClient.invalidateQueries(trpc.dashboard.getOverview.queryOptions()),
        ]);
        // Todo: Invalidate free tier usage
        router.push("/meetings");
      },
      onError: (error) => {
        toast.error(error.message);
      },
    })
  );

  const cancelMeeting = useMutation(
    trpc.meetings.cancel.mutationOptions({
      onSuccess: async () => {
        toast.success("Meeting cancelled successfully");
        await Promise.all([
          queryClient.invalidateQueries(
            trpc.meetings.getOne.queryOptions({ id: meetingId })
          ),
          queryClient.invalidateQueries(trpc.meetings.getMany.queryOptions({})),
          queryClient.invalidateQueries(trpc.dashboard.getOverview.queryOptions()),
        ]);
      },
      onError: (error) => {
        toast.error(error.message);
      },
    })
  );

  const handleCancelMeeting = async () => {
    const ok = await confirmCancel();

    if (!ok) return;

    await cancelMeeting.mutateAsync({ id: meetingId });
  };

  const handleRemoveMeeting = async () => {
    const ok = await confirmRemove();

    if (!ok) return;

    await removeMeeting.mutateAsync({ id: meetingId });
  };

  const isActive = data.status === "active";
  const isUpcoming = data.status === "upcoming";
  const isCancelled = data.status === "cancelled";
  const isCompleted = data.status === "completed";
  const isProcessing = data.status === "processing";

  return (
    <>
      <RemoveMeetingConfirmation />
      <CancelConfirmation />
      <UpdateMeetingDialog
        open={updateMeetingDialogOpen}
        onOpenChange={setUpdateMeetingDialogOpen}
        initialValues={data}
      />
      <div className="flex-1 py-4 px-4 md:px-8 flex flex-col gap-y-4">
        <MeetingIdViewHeader
          meetingId={meetingId}
          meetingName={data.name}
          agenda={data.agenda}
          scheduledAt={data.scheduledAt}
          onEdit={() => setUpdateMeetingDialogOpen(true)}
          onRemove={handleRemoveMeeting}
        />
        {!data.agent && !isCompleted && <p>Agent deleted</p>}
        <MeetingAgenda agenda={data.agenda} />
        <MeetingTasksBoard meetingId={meetingId} />
        {isCancelled && <CancelledState />}
        {isProcessing && <ProcessingState />}
        {isCompleted && <CompletedState data={data} />}
        {isActive && <ActiveState meetingId={meetingId}/>}
        {isUpcoming && (
          <UpcomingState
            hasAgent={!!data.agent}
            meetingId={meetingId}
            meetingName={data.name}
            agenda={data.agenda}
            scheduledAt={data.scheduledAt}
            onCancelMeeting={handleCancelMeeting}
            isCancelling={cancelMeeting.isPending}
          />
        )}
      </div>
    </>
  );
};

export const MeetingIdViewLoading = () => {
  return (
    <LoadingState
      title="Loading Meeting"
      description="This may take a few seconds"
    />
  );
};

export const MeetingIdViewError = () => {
  return (
    <ErrorState
      title="Error Loading Meeting"
      description="Please try again later"
    />
  );
};
