import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import test from "node:test";
import { initTRPC } from "@trpc/server";
import pg from "pg";
import "tsx/cjs";

const load = createRequire(import.meta.url);
const { drizzle } = load("drizzle-orm/node-postgres");

test("agents.remove detaches history and rejects live meetings", async (t) => {
  assert.ok(process.env.TEST_DATABASE_URL, "Set TEST_DATABASE_URL to a test PostgreSQL database");
  const client = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
  await client.connect();
  t.after(async () => {
    await client.end();
  });

  // Session-local tables shadow any application tables on this connection.
  await client.query(`
    CREATE TEMP TABLE agents (
      id text PRIMARY KEY, user_id text, name text, instructions text,
      voice text, created_at timestamp, updated_at timestamp
    );
    CREATE TEMP TABLE meetings (
      id text PRIMARY KEY, status text, summary text, transcript_url text,
      recording_url text, started_at timestamp, ended_at timestamp,
      agent_id text NOT NULL CONSTRAINT "custom agent FK"
        REFERENCES agents(id) ON DELETE CASCADE
    );
    INSERT INTO agents (id, user_id) VALUES
      ('done', 'owner'), ('active', 'owner'), ('processing', 'owner');
    INSERT INTO meetings VALUES
      ('history', 'completed', 'Planning notes', 'https://example.org/transcript',
       'https://example.org/video', '2026-01-01 09:00', '2026-01-01 09:30', 'done');
    INSERT INTO meetings (id, status, agent_id) VALUES
      ('live', 'active', 'active'), ('pending', 'processing', 'processing');
  `);
  const history = async () => (await client.query(
    "SELECT * FROM meetings WHERE id = 'history'"
  )).rows[0];
  const before = await history();
  assert.equal(before.agent_id, "done");
  await client.query(await readFile("drizzle/0002_preserve_meetings.sql", "utf8"));

  // Keep the real router and Drizzle queries. Supply a local session and stub Stream.
  function mock(filename, exports) {
    const previous = load.cache[filename];
    load.cache[filename] = { filename, loaded: true, exports };
    t.after(() => {
      if (previous) load.cache[filename] = previous;
      else delete load.cache[filename];
    });
  }
  const trpc = initTRPC.create();
  const deleted = [];
  mock(load.resolve("../../../db/index.ts"), { db: drizzle(client) });
  mock(load.resolve("../../../trpc/init.ts"), {
    createTRPCRouter: trpc.router,
    protectedProcedure: trpc.procedure,
  });
  mock(load.resolve("../../../lib/stream-video.ts"), {
    streamVideo: { deleteUsers: async ({ user_ids }) => deleted.push(...user_ids) },
  });
  const { agentsRouter } = load("../server/procedures.ts");
  const caller = agentsRouter.createCaller({ auth: { user: { id: "owner" } } });
  await caller.remove({ id: "done" });
  assert.deepEqual(await history(), { ...before, agent_id: null });

  for (const id of ["active", "processing"]) {
    await assert.rejects(caller.remove({ id }), { code: "BAD_REQUEST" });
  }
  const remaining = await client.query("SELECT id FROM agents ORDER BY id");
  assert.deepEqual(remaining.rows, [{ id: "active" }, { id: "processing" }]);
  assert.deepEqual(deleted, ["done"]);
});
