"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { useTRPC } from "@/trpc/client";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/error-state";
import { EmptyState } from "@/components/empty-state";
import { LoadingState } from "@/components/loading-state";

import {
  DecisionFilterBar,
  DecisionItemCard,
} from "../components/decision-register";

type TypeFilter = "all" | "decision" | "question";
type StatusFilter = "all" | "suggested" | "open" | "resolved";

export const OpenDecisionsView = () => {
  const trpc = useTRPC();
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  // "all" here means everything still needing attention: the server returns
  // suggested and open items when no status is given.
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const { data, isPending, isError } = useQuery(
    trpc.meetings.getOpenDecisionItems.queryOptions({
      type: typeFilter === "all" ? undefined : typeFilter,
      status: statusFilter === "all" ? undefined : statusFilter,
    })
  );

  return (
    <div className="flex-1 py-4 px-4 md:px-8 flex flex-col gap-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h5 className="font-medium text-xl">Decisions</h5>
          <p className="text-sm text-muted-foreground">
            Decisions and unresolved questions across all your meetings.
          </p>
        </div>
        <DecisionFilterBar
          typeFilter={typeFilter}
          statusFilter={statusFilter}
          onTypeChange={setTypeFilter}
          onStatusChange={setStatusFilter}
        />
      </div>
      {isPending ? (
        <Skeleton className="h-32 w-full" />
      ) : isError ? (
        <ErrorState
          title="Error loading decisions"
          description="Please try again later"
        />
      ) : data.length === 0 ? (
        <EmptyState
          title="Nothing open"
          description="Decisions and unresolved questions from completed meetings will appear here."
        />
      ) : (
        data.map((item) => (
          <DecisionItemCard
            key={item.id}
            item={item}
            meetingName={item.meetingName}
          />
        ))
      )}
    </div>
  );
};

export const OpenDecisionsViewLoading = () => (
  <LoadingState title="Loading Decisions" description="This may take a few seconds" />
);

export const OpenDecisionsViewError = () => (
  <ErrorState title="Error Loading Decisions" description="Please try again later" />
);
