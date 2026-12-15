import { DEFAULT_PAGE } from "@/constants";

export interface MeetingsFilterState {
  search: string;
  page: number;
  status: string | null;
  agentId: string;
  from: string;
  to: string;
}

export const hasActiveMeetingsFilters = (
  filters: Pick<MeetingsFilterState, "search" | "status" | "agentId" | "from" | "to">
): boolean =>
  Boolean(
    filters.search ||
      filters.status ||
      filters.agentId ||
      filters.from ||
      filters.to
  );

export const getResetMeetingsFilters = (): Partial<MeetingsFilterState> => ({
  search: "",
  status: null,
  agentId: "",
  from: "",
  to: "",
  page: DEFAULT_PAGE,
});

export const resolveMeetingsFilterUpdate = (
  oldState: MeetingsFilterState,
  update:
    | Partial<MeetingsFilterState>
    | null
    | ((old: MeetingsFilterState) => Partial<MeetingsFilterState> | null)
): Partial<MeetingsFilterState> | null => {
  const resolved = typeof update === "function" ? update(oldState) : update;
  if (!resolved) return resolved;

  const resetsPagination =
    ("search" in resolved && resolved.search !== oldState.search) ||
    ("status" in resolved && resolved.status !== oldState.status) ||
    ("agentId" in resolved && resolved.agentId !== oldState.agentId);

  if (resetsPagination && !("page" in resolved)) {
    return {
      ...resolved,
      page: DEFAULT_PAGE,
    };
  }

  return resolved;
};

export interface AgentsFilterState {
  search: string;
  page: number;
}

export const resolveAgentsFilterUpdate = (
  oldState: AgentsFilterState,
  update:
    | Partial<AgentsFilterState>
    | null
    | ((old: AgentsFilterState) => Partial<AgentsFilterState> | null)
): Partial<AgentsFilterState> | null => {
  const resolved = typeof update === "function" ? update(oldState) : update;
  if (!resolved) return resolved;

  const resetsPagination =
    "search" in resolved && resolved.search !== oldState.search;

  if (resetsPagination && !("page" in resolved)) {
    return {
      ...resolved,
      page: DEFAULT_PAGE,
    };
  }

  return resolved;
};
