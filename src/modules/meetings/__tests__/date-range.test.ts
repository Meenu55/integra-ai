import { describe, it } from "node:test";
import assert from "node:assert";
import { initTRPC, TRPCError } from "@trpc/server";

import { isReversedDateRange, REVERSED_DATE_RANGE_MESSAGE } from "@/lib/filters";

import { meetingsGetManySchema } from "../schemas";

const EARLY = "2026-01-01T00:00:00.000Z";
const LATE = "2026-12-31T23:59:59.999Z";

describe("isReversedDateRange", () => {
  it("is true only when from is later than to", () => {
    assert.strictEqual(isReversedDateRange(LATE, EARLY), true);
    assert.strictEqual(isReversedDateRange(EARLY, LATE), false);
    assert.strictEqual(isReversedDateRange(EARLY, EARLY), false);
  });

  it("never treats an open-ended or empty range as reversed", () => {
    for (const empty of ["", null, undefined]) {
      assert.strictEqual(isReversedDateRange(LATE, empty), false);
      assert.strictEqual(isReversedDateRange(empty, EARLY), false);
      assert.strictEqual(isReversedDateRange(empty, empty), false);
    }
  });

  it("compares instants instead of the text of the dates", () => {
    // 01:00 at +05:30 is 19:30 UTC on the day before.
    assert.strictEqual(
      isReversedDateRange("2026-06-02T01:00:00+05:30", "2026-06-01T20:00:00Z"),
      false
    );
    assert.strictEqual(
      isReversedDateRange("2026-06-01T20:00:00Z", "2026-06-02T01:00:00+05:30"),
      true
    );
  });

  it("works with the date-only values from a hand-edited URL", () => {
    assert.strictEqual(isReversedDateRange("2026-12-31", "2026-01-01"), true);
  });
});

describe("meetings.getMany date range input", () => {
  const t = initTRPC.create();
  const caller = t.createCallerFactory(
    t.router({
      getMany: t.procedure
        .input(meetingsGetManySchema)
        .query(({ input }) => input),
    })
  )({});

  it("rejects a reversed range with BAD_REQUEST and a clear message", async () => {
    await assert.rejects(caller.getMany({ from: LATE, to: EARLY }), (error) => {
      assert.ok(error instanceof TRPCError);
      assert.strictEqual(error.code, "BAD_REQUEST");
      assert.ok(error.message.includes(REVERSED_DATE_RANGE_MESSAGE));
      return true;
    });
  });

  it("accepts valid, equal and open-ended ranges", async () => {
    for (const range of [
      { from: EARLY, to: LATE },
      { from: EARLY, to: EARLY },
      { from: EARLY, to: "" },
      { from: "", to: LATE },
      { from: null, to: null },
      {},
    ]) {
      const input = await caller.getMany(range);
      assert.strictEqual(input.from, range.from);
      assert.strictEqual(input.to, range.to);
    }
  });

  it("keeps the other filters and pagination defaults", async () => {
    assert.deepStrictEqual(await caller.getMany({ search: "plan" }), {
      search: "plan",
      page: 1,
      pageSize: 10,
    });
    await assert.rejects(caller.getMany({ pageSize: 101 }));
  });
});
