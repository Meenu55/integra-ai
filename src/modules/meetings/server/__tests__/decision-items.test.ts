import { describe, it } from "node:test";
import assert from "node:assert";

import {
  buildDecisionDedupKey,
  buildDecisionItemUpdate,
  dedupeExtractedItems,
  extractAndStoreDecisionItems,
  filterNewDecisionItems,
  parseDecisionExtraction,
  resolveDecisionOwner,
} from "../decision-items";

describe("parseDecisionExtraction", () => {
  it("accepts structured provider output", () => {
    const items = parseDecisionExtraction(
      JSON.stringify({
        items: [
          {
            type: "decision",
            text: "Ship the beta on Friday",
            ownerName: "Ada Lovelace",
            sourceEvidence: "We agreed to ship the beta on Friday.",
            confidence: 0.92,
          },
          { type: "question", text: "Who owns the pricing page?" },
        ],
      })
    );

    assert.strictEqual(items.length, 2);
    assert.strictEqual(items[0].type, "decision");
    assert.strictEqual(items[0].ownerName, "Ada Lovelace");
    assert.strictEqual(items[1].confidence, undefined);
  });

  it("accepts output wrapped in a json code fence", () => {
    const items = parseDecisionExtraction(
      '```json\n{"items":[{"type":"question","text":"When do we launch?"}]}\n```'
    );
    assert.strictEqual(items.length, 1);
  });

  it("rejects malformed or out-of-contract output", () => {
    assert.throws(() => parseDecisionExtraction("not json"));
    assert.throws(() =>
      parseDecisionExtraction(
        JSON.stringify({ items: [{ type: "task", text: "Do it" }] })
      )
    );
    assert.throws(() =>
      parseDecisionExtraction(
        JSON.stringify({
          items: [{ type: "decision", text: "Ship it", confidence: 1.5 }],
        })
      )
    );
    assert.throws(() =>
      parseDecisionExtraction(
        JSON.stringify({ items: [{ type: "decision", text: "   " }] })
      )
    );
  });
});

describe("deduplication and reprocessing", () => {
  it("collapses duplicates that differ only in case and punctuation", () => {
    const items = dedupeExtractedItems([
      { type: "decision", text: "Ship the beta on Friday.", confidence: 0.6 },
      { type: "decision", text: "ship the beta on friday", confidence: 0.9 },
      { type: "question", text: "Ship the beta on Friday?" },
    ]);

    assert.strictEqual(items.length, 2);
    const decision = items.find((item) => item.type === "decision");
    assert.strictEqual(decision?.confidence, 0.9);
  });

  it("produces no new items when the same transcript is reprocessed", () => {
    const extracted = dedupeExtractedItems([
      { type: "decision", text: "Ship the beta on Friday" },
      { type: "question", text: "Who owns the pricing page?" },
    ]);
    const existingKeys = extracted.map((item) => item.dedupKey);

    assert.deepStrictEqual(
      filterNewDecisionItems(extracted, existingKeys),
      []
    );

    const withOneNew = dedupeExtractedItems([
      { type: "decision", text: "Ship the beta on Friday" },
      { type: "decision", text: "Hire a support engineer" },
    ]);
    const fresh = filterNewDecisionItems(withOneNew, existingKeys);
    assert.strictEqual(fresh.length, 1);
    assert.strictEqual(fresh[0].text, "Hire a support engineer");
  });
});

describe("resolveDecisionOwner", () => {
  const candidates = [
    { id: "user-1", name: "Ada Lovelace", email: "ada@example.com" },
    { id: "user-2", name: "Grace Hopper", email: "grace@example.com" },
    { id: "user-3", name: "Grace Hopper", email: "grace2@example.com" },
  ];

  it("links an unambiguous exact name or email match", () => {
    assert.strictEqual(
      resolveDecisionOwner("ada lovelace", candidates)?.id,
      "user-1"
    );
    assert.strictEqual(
      resolveDecisionOwner("GRACE@example.com", candidates)?.id,
      "user-2"
    );
  });

  it("does not guess for unknown, partial, or ambiguous names", () => {
    assert.strictEqual(resolveDecisionOwner("Ada", candidates), null);
    assert.strictEqual(resolveDecisionOwner("Grace Hopper", candidates), null);
    assert.strictEqual(resolveDecisionOwner("Nobody", candidates), null);
    assert.strictEqual(resolveDecisionOwner(null, candidates), null);
    assert.strictEqual(resolveDecisionOwner("  ", candidates), null);
  });
});

describe("buildDecisionItemUpdate", () => {
  const current = {
    type: "question" as const,
    text: "Who owns the pricing page?",
    status: "suggested" as const,
    ownerName: null,
    ownerUserId: null,
    resolvedAt: null,
  };
  const now = new Date("2026-12-25T00:00:00.000Z");

  it("applies edits and recomputes the dedup key", () => {
    const update = buildDecisionItemUpdate(
      current,
      { text: "  Ada owns the pricing page  ", type: "decision", status: "open" },
      now
    );

    assert.strictEqual(update.text, "Ada owns the pricing page");
    assert.strictEqual(update.type, "decision");
    assert.strictEqual(update.status, "open");
    assert.strictEqual(
      update.dedupKey,
      buildDecisionDedupKey("decision", "Ada owns the pricing page")
    );
    assert.strictEqual(update.resolvedAt, null);
    assert.strictEqual(update.updatedAt, now);
  });

  it("stamps resolvedAt on resolve and clears it on reopen", () => {
    const resolved = buildDecisionItemUpdate(
      current,
      { status: "resolved" },
      now
    );
    assert.strictEqual(resolved.resolvedAt, now);

    const reopened = buildDecisionItemUpdate(
      { ...current, status: "resolved", resolvedAt: now },
      { status: "open" },
      now
    );
    assert.strictEqual(reopened.resolvedAt, null);
  });

  it("keeps untouched fields and normalizes a cleared owner name", () => {
    const update = buildDecisionItemUpdate(
      { ...current, ownerName: "Ada Lovelace", ownerUserId: "user-1" },
      { ownerName: "   ", ownerUserId: null },
      now
    );

    assert.strictEqual(update.text, current.text);
    assert.strictEqual(update.ownerName, null);
    assert.strictEqual(update.ownerUserId, null);
  });
});

describe("extractAndStoreDecisionItems", () => {
  it("stores validated, deduplicated items", async () => {
    let storedTexts: string[] = [];
    const outcome = await extractAndStoreDecisionItems({
      extract: async () =>
        JSON.stringify({
          items: [
            { type: "decision", text: "Ship the beta on Friday" },
            { type: "decision", text: "ship the beta on friday." },
          ],
        }),
      store: async (items) => {
        storedTexts = items.map((item) => item.text);
        return items.length;
      },
    });

    assert.deepStrictEqual(outcome, { stored: 1, failed: false });
    assert.deepStrictEqual(storedTexts, ["Ship the beta on Friday"]);
  });

  it("never throws when the AI provider fails, so the summary survives", async () => {
    const errors: unknown[] = [];
    const outcome = await extractAndStoreDecisionItems({
      extract: async () => {
        throw new Error("provider unavailable");
      },
      store: async () => {
        throw new Error("store must not be called");
      },
      onError: (error) => errors.push(error),
    });

    assert.deepStrictEqual(outcome, { stored: 0, failed: true });
    assert.strictEqual(errors.length, 1);
  });

  it("never throws on malformed provider output or storage failure", async () => {
    const malformed = await extractAndStoreDecisionItems({
      extract: async () => "Here are the decisions: ship it",
      store: async () => 1,
    });
    assert.deepStrictEqual(malformed, { stored: 0, failed: true });

    const storageFailure = await extractAndStoreDecisionItems({
      extract: async () =>
        JSON.stringify({
          items: [{ type: "decision", text: "Ship the beta on Friday" }],
        }),
      store: async () => {
        throw new Error("database unavailable");
      },
    });
    assert.deepStrictEqual(storageFailure, { stored: 0, failed: true });
  });
});
