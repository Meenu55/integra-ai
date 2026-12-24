import assert from "node:assert/strict";
import test from "node:test";
import { processWebhookOnce, webhookEventId } from "../webhook-events";

function memoryStore() {
  const ids = new Set<string>();
  return {
    async claim(id: string) {
      if (ids.has(id)) return false;
      ids.add(id);
      return true;
    },
    async release(id: string) {
      ids.delete(id);
    },
  };
}

test("Stream header takes precedence, then payload IDs", () => {
  assert.equal(webhookEventId("delivery", { event_id: "event" }), "delivery");
  assert.equal(webhookEventId(null, { event_id: "event" }), "event");
  assert.equal(webhookEventId(null, { id: "event" }), "event");
});

test("fallback ignores refreshed URLs and distinguishes simultaneous messages", () => {
  const call = { type: "call.transcription_ready", call_cid: "default:a", created_at: "t" };
  assert.equal(webhookEventId(null, call), webhookEventId(null, { ...call, url: "new" }));
  const chat = { type: "message.new", channel_id: "a", created_at: "t" };
  assert.notEqual(
    webhookEventId(null, { ...chat, message: { id: "1" } }),
    webhookEventId(null, { ...chat, message: { id: "2" } })
  );
});

for (const type of ["message.new", "call.transcription_ready"]) {
  test(type + " dispatches once across concurrent and subsequent deliveries", async () => {
    const store = memoryStore();
    const id = webhookEventId(null, { type, cid: "default:a", created_at: "t" });
    let calls = 0;
    const deliver = () => processWebhookOnce(store, id, async () => {
      calls++;
      return Response.json({ status: "ok" });
    });
    const [first, concurrent] = await Promise.all([deliver(), deliver()]);
    assert.deepEqual(await first.json(), { status: "ok" });
    for (const response of [concurrent, await deliver()]) {
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { status: "duplicate" });
    }
    assert.equal(calls, 1);
  });
}

test("exceptions and error responses release the claim until success", async () => {
  const store = memoryStore();
  await assert.rejects(processWebhookOnce(store, "a", async () => {
    throw new Error("send failed");
  }), /send failed/);
  const failed = await processWebhookOnce(store, "a", async () => new Response(null, { status: 502 }));
  assert.equal(failed.status, 502);
  const retry = await processWebhookOnce(store, "a", async () => Response.json({ status: "ok" }));
  assert.deepEqual(await retry.json(), { status: "ok" });
});
