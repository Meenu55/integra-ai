"use client";

import { useRouter } from "next/navigation";
import { useSuspenseQuery } from "@tanstack/react-query";

import { useTRPC } from "@/trpc/client";
import { DataTable } from "@/components/data-table";
import { ErrorState } from "@/components/error-state";
import { isReversedDateRange, REVERSED_DATE_RANGE_MESSAGE } from "@/lib/filters";
import { EmptyState } from "@/components/empty-state";
import { LoadingState } from "@/components/loading-state";
import { DataPagination } from "@/components/data-pagination";

import { columns } from "../components/column";
import { useMeetingsFilters } from "../../hooks/use-meetings-filter";

export const MeetingsView = () => {
  const [filters] = useMeetingsFilters();

  // Don't send a range the server will reject. Once the range is fixed, the
  // list mounts again and runs its query.
  if (isReversedDateRange(filters.from, filters.to)) {
    return (
      <p
        role="alert"
        className="px-4 md:px-8 py-10 text-center text-sm text-destructive"
      >
        {REVERSED_DATE_RANGE_MESSAGE} Change or clear the date range to see your
        meetings.
      </p>
    );
  }

  return <MeetingsList />;
};

const MeetingsList = () => {
  const trpc = useTRPC();
  const router = useRouter();
  const [filters, setFilters] = useMeetingsFilters();

  const { data } = useSuspenseQuery(
    trpc.meetings.getMany.queryOptions({
      ...filters,
    })
  );

  const hasActiveFilters = Boolean(
    filters.search.trim() ||
      filters.status ||
      filters.agentId ||
      filters.from ||
      filters.to ||
      filters.page > 1
  );

  return (
    <div className="flex-1 pb-4 px-4 md:px-8 flex flex-col gap-y-4">
      <DataTable
        data={data.items}
        columns={columns}
        onRowClick={(row) => router.push(`/meetings/${row.id}`)}
        emptyMessage={
          data.items.length === 0
            ? hasActiveFilters
              ? "No matching results found."
              : null
            : undefined
        }
      />
      <DataPagination
        page={filters.page}
        totalPages={data.totalPages}
        onPageChange={(page) => setFilters({ page })}
      />
      {data.items.length === 0 && !hasActiveFilters && (
        <EmptyState
          title="Create your first meeting"
          description="Schedule a meeting and invite an agent to join. Agents will follow your instructions and interact with participants during the call."
        />
      )}
    </div>
  );
};

export const MeetingsViewLoading = () => {
  return (
    <LoadingState
      title="Loading Meetings"
      description="This may take a few seconds"
    />
  );
};
export const MeetingsViewError = () => {
  return (
    <ErrorState
      title="Error Loading Meetings"
      description="Something went wrong"
    />
  );
};
