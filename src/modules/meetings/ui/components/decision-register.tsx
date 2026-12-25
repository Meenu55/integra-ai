"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  CheckIcon,
  CircleHelpIcon,
  GavelIcon,
  ListChecksIcon,
  PencilIcon,
  RotateCcwIcon,
  Trash2Icon,
  UserCheckIcon,
} from "lucide-react";

import { useTRPC } from "@/trpc/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { DecisionItem } from "../../types";

type TypeFilter = "all" | "decision" | "question";
type StatusFilter = "all" | "suggested" | "open" | "resolved";

export const DecisionItemCard = ({
  item,
  meetingName,
}: {
  item: DecisionItem;
  meetingName?: string;
}) => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [isEditing, setIsEditing] = useState(false);
  const [draftText, setDraftText] = useState(item.text);
  const [draftOwnerName, setDraftOwnerName] = useState(item.ownerName ?? "");

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries(
        trpc.meetings.getDecisionItems.queryOptions({
          meetingId: item.meetingId,
        })
      ),
      queryClient.invalidateQueries(
        trpc.meetings.getOpenDecisionItems.queryOptions({})
      ),
    ]);
  };

  const updateItem = useMutation(
    trpc.meetings.updateDecisionItem.mutationOptions({
      onSuccess: async () => {
        setIsEditing(false);
        await invalidate();
      },
      onError: (error) => toast.error(error.message),
    })
  );

  const resolveItem = useMutation(
    trpc.meetings.resolveDecisionItem.mutationOptions({
      onSuccess: invalidate,
      onError: (error) => toast.error(error.message),
    })
  );

  const removeItem = useMutation(
    trpc.meetings.removeDecisionItem.mutationOptions({
      onSuccess: invalidate,
      onError: (error) => toast.error(error.message),
    })
  );

  const isPending =
    updateItem.isPending || resolveItem.isPending || removeItem.isPending;
  const ownerLabel = item.owner?.name ?? item.ownerName;

  return (
    <div className="rounded-lg border bg-white px-4 py-3 flex flex-col gap-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={item.type === "decision" ? "default" : "secondary"}>
          {item.type === "decision" ? (
            <GavelIcon className="size-3" />
          ) : (
            <CircleHelpIcon className="size-3" />
          )}
          {item.type === "decision" ? "Decision" : "Open question"}
        </Badge>
        <Badge variant="outline">
          {item.status === "suggested"
            ? "Suggested by AI"
            : item.status === "open"
              ? "Open"
              : "Resolved"}
        </Badge>
        {item.confidence !== null && (
          <span className="text-xs text-muted-foreground">
            {Math.round(item.confidence * 100)}% confidence
          </span>
        )}
        {meetingName && (
          <Link
            href={`/meetings/${item.meetingId}`}
            className="text-xs underline underline-offset-4"
          >
            {meetingName}
          </Link>
        )}
      </div>

      {isEditing ? (
        <div className="flex flex-col gap-y-2">
          <Textarea
            value={draftText}
            onChange={(event) => setDraftText(event.target.value)}
            aria-label="Decision item text"
            maxLength={500}
          />
          <Input
            value={draftOwnerName}
            onChange={(event) => setDraftOwnerName(event.target.value)}
            placeholder="Owner name (optional)"
            aria-label="Owner name"
            maxLength={120}
          />
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              disabled={isPending || !draftText.trim()}
              onClick={() =>
                updateItem.mutate({
                  id: item.id,
                  text: draftText.trim(),
                  ownerName: draftOwnerName.trim() || null,
                })
              }
            >
              Save
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isPending}
              onClick={() => {
                setDraftText(item.text);
                setDraftOwnerName(item.ownerName ?? "");
                setIsEditing(false);
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <>
          <p className="text-sm">{item.text}</p>
          {item.sourceEvidence && (
            <blockquote className="border-l-2 pl-3 text-xs text-muted-foreground italic">
              {item.sourceEvidence}
            </blockquote>
          )}
          <p className="text-xs text-muted-foreground">
            {ownerLabel
              ? `Owner: ${ownerLabel}${item.owner ? "" : " (not linked to a workspace member)"}`
              : "No owner assigned"}
          </p>
          <div className="flex flex-wrap gap-2">
            {item.status === "suggested" && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={() =>
                  updateItem.mutate({ id: item.id, status: "open" })
                }
              >
                <CheckIcon className="size-4" />
                Confirm
              </Button>
            )}
            {item.status !== "resolved" ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={() =>
                  resolveItem.mutate({ id: item.id, resolved: true })
                }
              >
                <CheckIcon className="size-4" />
                Mark resolved
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={() =>
                  resolveItem.mutate({ id: item.id, resolved: false })
                }
              >
                <RotateCcwIcon className="size-4" />
                Reopen
              </Button>
            )}
            {!item.owner && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={() =>
                  updateItem.mutate({ id: item.id, assignToMe: true })
                }
              >
                <UserCheckIcon className="size-4" />
                Assign to me
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isPending}
              onClick={() => setIsEditing(true)}
            >
              <PencilIcon className="size-4" />
              Edit
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isPending}
              aria-label="Remove decision item"
              onClick={() => removeItem.mutate({ id: item.id })}
            >
              <Trash2Icon className="size-4" />
            </Button>
          </div>
        </>
      )}
    </div>
  );
};

export const DecisionFilterBar = ({
  typeFilter,
  statusFilter,
  onTypeChange,
  onStatusChange,
  includeAllStatuses = true,
}: {
  typeFilter: TypeFilter;
  statusFilter: StatusFilter;
  onTypeChange: (value: TypeFilter) => void;
  onStatusChange: (value: StatusFilter) => void;
  includeAllStatuses?: boolean;
}) => (
  <div className="flex flex-wrap gap-2">
    <Select
      value={typeFilter}
      onValueChange={(value) => onTypeChange(value as TypeFilter)}
    >
      <SelectTrigger className="w-44" aria-label="Filter by item type">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All items</SelectItem>
        <SelectItem value="decision">Decisions</SelectItem>
        <SelectItem value="question">Open questions</SelectItem>
      </SelectContent>
    </Select>
    <Select
      value={statusFilter}
      onValueChange={(value) => onStatusChange(value as StatusFilter)}
    >
      <SelectTrigger className="w-44" aria-label="Filter by item status">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {includeAllStatuses && <SelectItem value="all">All statuses</SelectItem>}
        <SelectItem value="suggested">Suggested by AI</SelectItem>
        <SelectItem value="open">Open</SelectItem>
        <SelectItem value="resolved">Resolved</SelectItem>
      </SelectContent>
    </Select>
  </div>
);

export const DecisionRegister = ({ meetingId }: { meetingId: string }) => {
  const trpc = useTRPC();
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const { data, isPending, isError } = useQuery(
    trpc.meetings.getDecisionItems.queryOptions({
      meetingId,
      type: typeFilter === "all" ? undefined : typeFilter,
      status: statusFilter === "all" ? undefined : statusFilter,
    })
  );

  return (
    <section className="flex flex-col gap-y-3" aria-label="Decision register">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-x-2 font-medium">
          <ListChecksIcon className="size-5" />
          Decisions and open questions
        </h3>
        <DecisionFilterBar
          typeFilter={typeFilter}
          statusFilter={statusFilter}
          onTypeChange={setTypeFilter}
          onStatusChange={setStatusFilter}
        />
      </div>
      {isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : isError ? (
        <p className="text-sm text-muted-foreground">
          Decision items could not be loaded.
        </p>
      ) : data.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No decisions or open questions were extracted from this meeting yet.
        </p>
      ) : (
        data.map((item) => <DecisionItemCard key={item.id} item={item} />)
      )}
    </section>
  );
};
