import { createHash } from "node:crypto";

export function webhookEventId(header: string | null, event: Record<string, unknown>) {
  for (const id of [header, event.event_id, event.id]) {
    if (typeof id === "string" && id.trim()) return id.trim();
  }

  const call = event.call as { cid?: string } | undefined;
  const message = event.message as { id?: string } | undefined;
  const cid = event.call_cid ?? call?.cid ?? event.cid ?? event.channel_id;
  const identity = cid && event.created_at
    ? [event.type, cid, event.created_at, message?.id]
    : event;

  return "sha256:" + createHash("sha256").update(JSON.stringify(identity)).digest("hex");
}

interface WebhookStore {
  claim(id: string): Promise<boolean>;
  release(id: string): Promise<void>;
}

export async function processWebhookOnce(
  store: WebhookStore,
  id: string,
  handle: () => Promise<Response>
) {
  if (!(await store.claim(id))) {
    return Response.json({ status: "duplicate" });
  }

  let succeeded = false;
  try {
    const response = await handle();
    succeeded = response.ok;
    return response;
  } finally {
    if (!succeeded) await store.release(id);
  }
}
