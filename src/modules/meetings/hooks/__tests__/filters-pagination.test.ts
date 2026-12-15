import { describe, it } from "node:test";
import assert from "node:assert";
import {
  getResetMeetingsFilters,
  hasActiveMeetingsFilters,
  resolveMeetingsFilterUpdate,
  MeetingsFilterState,
  resolveAgentsFilterUpdate,
  AgentsFilterState,
} from "../../../../lib/filters";
import { getClampedPage } from "../../../../components/data-pagination";
import { DEFAULT_PAGE } from "../../../../constants";
import { MeetingStatus } from "../../types";

describe("Meetings clear filters helpers", () => {
  const emptyFilters = {
    search: "",
    status: null,
    agentId: "",
    from: "",
    to: "",
  };

  it("hides the clear action when every filter is at its default", () => {
    assert.strictEqual(hasActiveMeetingsFilters(emptyFilters), false);
  });

  it("shows the clear action for each supported active filter", () => {
    assert.strictEqual(hasActiveMeetingsFilters({ ...emptyFilters, search: "planning" }), true);
    assert.strictEqual(hasActiveMeetingsFilters({ ...emptyFilters, status: MeetingStatus.Completed }), true);
    assert.strictEqual(hasActiveMeetingsFilters({ ...emptyFilters, agentId: "agent-123" }), true);
    assert.strictEqual(hasActiveMeetingsFilters({ ...emptyFilters, from: "2026-11-01T00:00:00.000Z" }), true);
    assert.strictEqual(hasActiveMeetingsFilters({ ...emptyFilters, to: "2026-11-30T23:59:59.999Z" }), true);
  });

  it("resets every filter and pagination to the default page", () => {
    assert.deepStrictEqual(getResetMeetingsFilters(), {
      search: "",
      status: null,
      agentId: "",
      from: "",
      to: "",
      page: DEFAULT_PAGE,
    });
  });

  it("does not mutate the provided filter state while detecting active filters", () => {
    const filters = {
      search: "roadmap",
      status: MeetingStatus.Active,
      agentId: "agent-42",
      from: "",
      to: "",
    };
    const snapshot = { ...filters };

    assert.strictEqual(hasActiveMeetingsFilters(filters), true);
    assert.deepStrictEqual(filters, snapshot);
  });
});

describe("Production filter updater utilities", () => {
  it("Meetings search resets page 3 to page 1", () => {
    const oldState: MeetingsFilterState = {
      search: "",
      page: 3,
      status: null,
      agentId: "",
      from: "",
      to: "",
    };

    const result = resolveMeetingsFilterUpdate(oldState, { search: "Engineering sync" });
    assert.deepStrictEqual(result, {
      search: "Engineering sync",
      page: 1,
    });
  });

  it("Meeting status changes reset pagination", () => {
    const oldState: MeetingsFilterState = {
      search: "",
      page: 4,
      status: null,
      agentId: "",
      from: "",
      to: "",
    };

    const result = resolveMeetingsFilterUpdate(oldState, { status: MeetingStatus.Completed });
    assert.deepStrictEqual(result, {
      status: MeetingStatus.Completed,
      page: 1,
    });

    const changedState: MeetingsFilterState = {
      ...oldState,
      status: MeetingStatus.Completed,
      page: 5,
    };
    const nextResult = resolveMeetingsFilterUpdate(changedState, { status: MeetingStatus.Active });
    assert.deepStrictEqual(nextResult, {
      status: MeetingStatus.Active,
      page: 1,
    });
  });

  it("Meeting agent filter changes reset pagination", () => {
    const oldState: MeetingsFilterState = {
      search: "",
      page: 2,
      status: null,
      agentId: "",
      from: "",
      to: "",
    };

    const result = resolveMeetingsFilterUpdate(oldState, { agentId: "agent-123" });
    assert.deepStrictEqual(result, {
      agentId: "agent-123",
      page: 1,
    });
  });

  it("Agents search resets page 2 to page 1", () => {
    const oldState: AgentsFilterState = {
      search: "",
      page: 2,
    };

    const result = resolveAgentsFilterUpdate(oldState, { search: "Support Agent" });
    assert.deepStrictEqual(result, {
      search: "Support Agent",
      page: 1,
    });
  });

  it("Clearing search resets pagination", () => {
    const oldMeetingState: MeetingsFilterState = {
      search: "standup",
      page: 3,
      status: null,
      agentId: "",
      from: "",
      to: "",
    };

    const meetingResult = resolveMeetingsFilterUpdate(oldMeetingState, { search: "" });
    assert.deepStrictEqual(meetingResult, {
      search: "",
      page: 1,
    });

    const oldAgentState: AgentsFilterState = {
      search: "bot",
      page: 4,
    };

    const agentResult = resolveAgentsFilterUpdate(oldAgentState, { search: "" });
    assert.deepStrictEqual(agentResult, {
      search: "",
      page: 1,
    });
  });

  it("Rapid search updates do not leave stale pagination state", () => {
    let state: MeetingsFilterState = {
      search: "",
      page: 5,
      status: null,
      agentId: "",
      from: "",
      to: "",
    };

    const step1 = resolveMeetingsFilterUpdate(state, { search: "a" });
    state = { ...state, ...step1 } as MeetingsFilterState;
    assert.strictEqual(state.page, 1);

    const step2 = resolveMeetingsFilterUpdate(state, { search: "ab" });
    state = { ...state, ...step2 } as MeetingsFilterState;
    assert.strictEqual(state.page, 1);

    const step3 = resolveMeetingsFilterUpdate(state, { search: "abc" });
    state = { ...state, ...step3 } as MeetingsFilterState;
    assert.strictEqual(state.page, 1);
  });

  it("Setting the same search/status/agentId value does not reset page", () => {
    const oldState: MeetingsFilterState = {
      search: "existing",
      page: 3,
      status: MeetingStatus.Completed,
      agentId: "agent-1",
      from: "",
      to: "",
    };

    const searchResult = resolveMeetingsFilterUpdate(oldState, { search: "existing" });
    assert.deepStrictEqual(searchResult, { search: "existing" });

    const statusResult = resolveMeetingsFilterUpdate(oldState, { status: MeetingStatus.Completed });
    assert.deepStrictEqual(statusResult, { status: MeetingStatus.Completed });

    const agentResult = resolveMeetingsFilterUpdate(oldState, { agentId: "agent-1" });
    assert.deepStrictEqual(agentResult, { agentId: "agent-1" });
  });

  it("Explicit page updates are preserved even if passed with other filters", () => {
    const oldState: MeetingsFilterState = {
      search: "",
      page: 1,
      status: null,
      agentId: "",
      from: "",
      to: "",
    };

    const result = resolveMeetingsFilterUpdate(oldState, { search: "test", page: 2 });
    assert.deepStrictEqual(result, {
      search: "test",
      page: 2,
    });
  });

  it("Handles functional updater form", () => {
    const oldState: MeetingsFilterState = {
      search: "",
      page: 3,
      status: null,
      agentId: "",
      from: "",
      to: "",
    };

    const result = resolveMeetingsFilterUpdate(oldState, (prev) => ({
      search: prev.search + "new-query",
    }));
    assert.deepStrictEqual(result, {
      search: "new-query",
      page: 1,
    });
  });
});

describe("DataPagination getClampedPage production utility", () => {
  it("Zero matching results preserve page 1 without invalid values", () => {
    assert.strictEqual(getClampedPage(1, 0), 1);
    assert.strictEqual(getClampedPage(0, 0), 1);
    assert.strictEqual(getClampedPage(-1, 0), 1);
  });

  it("Pagination clamps an out-of-range page to totalPages", () => {
    assert.strictEqual(getClampedPage(5, 3), 3);
    assert.strictEqual(getClampedPage(10, 1), 1);
    assert.strictEqual(getClampedPage(2, 4), 2);
  });

  it("Pagination handles negative or 0 page input safely", () => {
    assert.strictEqual(getClampedPage(-5, 5), 1);
    assert.strictEqual(getClampedPage(0, 5), 1);
  });
});
