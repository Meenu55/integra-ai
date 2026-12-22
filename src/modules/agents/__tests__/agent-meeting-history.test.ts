import assert from "node:assert/strict";
import test from "node:test";

import { agentGetOneSchema } from "../schemas";
import { MeetingStatus } from "@/modules/meetings/types";

test("agent meeting history query applies safe defaults", () => {
  assert.deepEqual(agentGetOneSchema.parse({ id: "agent-1" }), {
    id: "agent-1",
    page: 1,
    pageSize: 10,
  });
});

test("agent meeting history query accepts supported status filters", () => {
  const result = agentGetOneSchema.parse({
    id: "agent-1",
    page: 2,
    pageSize: 20,
    search: "planning",
    status: MeetingStatus.Completed,
  });

  assert.equal(result.status, MeetingStatus.Completed);
  assert.equal(result.page, 2);
  assert.equal(result.pageSize, 20);
});

test("agent meeting history query rejects invalid pagination", () => {
  assert.throws(() => agentGetOneSchema.parse({ id: "agent-1", page: 0 }));
  assert.throws(() => agentGetOneSchema.parse({ id: "agent-1", pageSize: 101 }));
});
