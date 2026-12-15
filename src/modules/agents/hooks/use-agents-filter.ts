import { DEFAULT_PAGE } from "@/constants";
import { resolveAgentsFilterUpdate, AgentsFilterState } from "@/lib/filters";

import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";

export { resolveAgentsFilterUpdate };
export type { AgentsFilterState };

export const useAgentsFilter = () => {
  const [filters, setQueryStates] = useQueryStates({
    search: parseAsString.withDefault("").withOptions({ clearOnDefault: true }),
    page: parseAsInteger.withDefault(DEFAULT_PAGE).withOptions({ clearOnDefault: true }),
  });

  const setFilters: typeof setQueryStates = (values, options) => {
    return setQueryStates((old) => {
      return resolveAgentsFilterUpdate(old as unknown as AgentsFilterState, values as unknown as Partial<AgentsFilterState>);
    }, options);
  };

  return [filters, setFilters] as const;
};

