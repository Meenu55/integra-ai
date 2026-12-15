import { DEFAULT_PAGE } from "@/constants";
import {
  resolveMeetingsFilterUpdate,
  MeetingsFilterState,
} from "@/lib/filters";

import {
  parseAsInteger,
  parseAsString,
  useQueryStates,
  parseAsStringEnum,
} from "nuqs";

import { MeetingStatus } from "../types";

export { resolveMeetingsFilterUpdate };
export type { MeetingsFilterState };

export const useMeetingsFilters = () => {
  const [filters, setQueryStates] = useQueryStates({
    search: parseAsString.withDefault("").withOptions({ clearOnDefault: true }),
    page: parseAsInteger
      .withDefault(DEFAULT_PAGE)
      .withOptions({ clearOnDefault: true }),
    status: parseAsStringEnum(Object.values(MeetingStatus)),
    agentId: parseAsString
      .withDefault("")
      .withOptions({ clearOnDefault: true }),
    from: parseAsString.withDefault("").withOptions({ clearOnDefault: true }),
    to: parseAsString.withDefault("").withOptions({ clearOnDefault: true }),
  });

  const setFilters: typeof setQueryStates = (values, options) => {
    return setQueryStates((old) => {
      return resolveMeetingsFilterUpdate(old as unknown as MeetingsFilterState, values as unknown as Partial<MeetingsFilterState>);
    }, options);
  };

  return [filters, setFilters] as const;
};
