import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Dispatch, SetStateAction, useEffect, useState } from "react";

import {
  CommandResponsiveDialog,
  CommandInput,
  CommandItem,
  CommandList,
  CommandGroup,
  CommandEmpty,
} from "@/components/ui/command";

import { useTRPC } from "@/trpc/client";
import { GeneratedAvatar } from "@/components/generated-avatar";

interface Props {
  open: boolean;
  setOpen: Dispatch<SetStateAction<boolean>>;
}

export const DashboardCommand = ({ open, setOpen }: Props) => {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState(search);

  useEffect(() => {
    const timeoutId = setTimeout(() => setDebouncedSearch(search), 200);

    return () => clearTimeout(timeoutId);
  }, [search]);

  const trpc = useTRPC();
  const meetings = useQuery(
    trpc.meetings.getMany.queryOptions({
      search: debouncedSearch,
      pageSize: 100,
    })
  );
  const agents = useQuery(
    trpc.agents.getMany.queryOptions({
      search: debouncedSearch,
      pageSize: 100,
    })
  );

  const isDebouncing = search !== debouncedSearch;
  const isLoading =
    isDebouncing || meetings.isFetching || agents.isFetching;
  const hasQueryError = meetings.isError || agents.isError;
  const meetingItems = isDebouncing ? [] : meetings.data?.items ?? [];
  const agentItems = isDebouncing ? [] : agents.data?.items ?? [];
  const hasResults = meetingItems.length > 0 || agentItems.length > 0;

  return (
    <CommandResponsiveDialog
      shouldFilter={false}
      open={open}
      onOpenChange={setOpen}
    >
      <CommandInput
        placeholder="Find a meeting or agent"
        value={search}
        onValueChange={(value) => setSearch(value)}
      />
      <CommandList>
        {isLoading && (
          <div
            role="status"
            className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground"
          >
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            {search.trim() ? "Searching..." : "Loading meetings and agents..."}
          </div>
        )}

        {!isLoading && !hasResults && (
          <CommandEmpty>
            {hasQueryError
              ? "Unable to load results. Please try again."
              : search.trim()
                ? `No results found for "${search}"`
                : "Start typing to search meetings and agents."}
          </CommandEmpty>
        )}

        {!isLoading && hasQueryError && hasResults && (
          <div
            role="alert"
            className="px-3 py-2 text-sm text-destructive"
          >
            Some results could not be loaded.
          </div>
        )}

        {meetingItems.length > 0 && (
          <CommandGroup heading="Meetings">
            {meetingItems.map((meeting) => (
              <CommandItem
                onSelect={() => {
                  router.push(`/meetings/${meeting.id}`);
                  setOpen(false);
                }}
                key={meeting.id}
              >
                {meeting.name}
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {agentItems.length > 0 && (
          <CommandGroup heading="Agents">
            {agentItems.map((agent) => (
              <CommandItem
                onSelect={() => {
                  router.push(`/agents/${agent.id}`);
                  setOpen(false);
                }}
                key={agent.id}
              >
                <GeneratedAvatar
                  seed={agent.name}
                  variant="botttsNeutral"
                  className="size-4"
                />
                {agent.name}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
    </CommandResponsiveDialog>
  );
};
