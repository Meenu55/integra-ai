import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const load = createRequire(import.meta.url);
const { initTRPC } = load("@trpc/server");
const { drizzle } = load("drizzle-orm/neon-http");
const trpc = initTRPC.create();

// Use the real mutation and SQL builder without loading server-only services.
function stub(path, exports) {
  const filename = load.resolve(path);
  load.cache[filename] = { filename, loaded: true, exports };
}

let state;
const db = drizzle({ client: async (sql, params) => {
  if (sql.startsWith("select")) {
    return { rows: state.fail === "ownership" ? [] : [["agent", "Ada"]] };
  }
  assert.match(sql, /^insert into "meetings".*select .*from "agents" where/i);
  state.steps.push("insert");
  if (state.fail === "insert") throw new Error("insert failed");
  if (state.fail === "deleted") return { rows: [] };
  const row = [params[0], params[1], params[2], "owner", "agent", "upcoming"];
  state.rows.push(row);
  return { rows: [row] };
} });

const streamVideo = {
  video: {
    call(type, id) {
      assert.equal(type, "default");
      state.id = id;
      return {
        async create({ data }) {
          state.steps.push("create");
          if (state.fail === "create") throw new Error("create failed");
          state.data = data;
        },
        async delete() {
          state.steps.push("delete");
          if (state.cleanupFails) throw new Error("cleanup failed");
        },
      };
    },
  },
  async upsertUsers(users) {
    state.steps.push("upsert");
    if (state.fail === "upsert") throw new Error("upsert failed");
    state.users = users;
  },
};

stub("@/db", { db });
stub("@/lib/stream-video", { streamVideo });
stub("@/lib/avatar", { generateAvatarUri: ({ seed }) => seed });
stub("@/lib/stream-chat", {});
stub("@/inngest/client", {});
stub("@/inngest/functions", {});
stub("@/trpc/init", { createTRPCRouter: trpc.router, protectedProcedure: trpc.procedure });
const { meetingsRouter } = load("../procedures.ts");
const caller = meetingsRouter.createCaller({ auth: { user: { id: "owner" } } });

function create(fail, cleanupFails = false) {
  state = { fail, cleanupFails, steps: [], rows: [] };
  return caller.create({ name: "Planning", agentId: "agent", agenda: "Agenda" });
}

test("a rejected Stream call leaves no meeting row", async () => {
  await assert.rejects(create("create"), /create failed/);
  assert.deepEqual(state.steps, ["create"]);
  assert.deepEqual(state.rows, []);
});

test("an unowned agent never reaches Stream", async () => {
  await assert.rejects(create("ownership"), { code: "NOT_FOUND" });
  assert.deepEqual(state.steps, []);
});

for (const failure of ["upsert", "insert", "deleted"]) {
  test("cleans up the created call on " + failure, async () => {
    await assert.rejects(create(failure), failure === "deleted"
      ? { code: "NOT_FOUND" } : new RegExp(failure + " failed"));
    assert.deepEqual(state.steps, failure === "upsert"
      ? ["create", "upsert", "delete"] : ["create", "upsert", "insert", "delete"]);
    assert.deepEqual(state.rows, []);
  });
}

test("cleanup failure preserves the original error", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  await assert.rejects(create("insert", true), /insert failed/);
  assert.equal(log.mock.callCount(), 1);
});

test("the call and meeting share an ID and preserve settings and agent details", async () => {
  const meeting = await create();
  assert.deepEqual(state.steps, ["create", "upsert", "insert"]);
  assert.ok(meeting.id);
  assert.equal(meeting.id, state.id);
  assert.equal(meeting.agenda, "Agenda");
  assert.deepEqual(state.data, {
    created_by_id: "owner",
    custom: { meetingId: meeting.id, meetingName: "Planning" },
    settings_override: {
      transcription: { language: "en", mode: "auto-on", closed_caption_mode: "auto-on" },
      recording: { mode: "auto-on", quality: "1080p" },
    },
  });
  assert.deepEqual(state.users, [{ id: "agent", name: "Ada", role: "user", image: "Ada" }]);
});
