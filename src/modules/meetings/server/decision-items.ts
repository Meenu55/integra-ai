import { createHash } from "node:crypto";

import { z } from "zod";

/**
 * Pure helpers for the meeting decision register (issue #212).
 *
 * Everything in this file is free of database and network access so the
 * extraction contract can be unit tested directly: provider output
 * validation, deduplication, owner resolution, edit handling, and the
 * guarantee that an extraction failure never blocks the markdown summary.
 */

export const DECISION_ITEM_TYPES = ["decision", "question"] as const;
export const DECISION_ITEM_STATUSES = [
  "suggested",
  "open",
  "resolved",
] as const;

export type DecisionItemType = (typeof DECISION_ITEM_TYPES)[number];
export type DecisionItemStatus = (typeof DECISION_ITEM_STATUSES)[number];

const MAX_ITEMS_PER_MEETING = 50;

export const extractedDecisionItemSchema = z.object({
  type: z.enum(DECISION_ITEM_TYPES),
  text: z.string().trim().min(1).max(500),
  ownerName: z.string().trim().min(1).max(120).nullish(),
  sourceEvidence: z.string().trim().min(1).max(1_000).nullish(),
  confidence: z.number().min(0).max(1).nullish(),
});

export type ExtractedDecisionItem = z.infer<
  typeof extractedDecisionItemSchema
>;

export const decisionExtractionSchema = z.object({
  items: z.array(extractedDecisionItemSchema).max(MAX_ITEMS_PER_MEETING),
});

/**
 * Parse and validate raw provider output. Accepts a JSON string (optionally
 * wrapped in a markdown code fence) or an already-parsed value. Throws on
 * anything that does not match the contract; callers that must not fail use
 * {@link extractAndStoreDecisionItems}.
 */
export function parseDecisionExtraction(
  raw: unknown
): ExtractedDecisionItem[] {
  let value: unknown = raw;

  if (typeof raw === "string") {
    const unfenced = raw
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "");
    value = JSON.parse(unfenced);
  }

  return decisionExtractionSchema.parse(value).items;
}

/** Collapse case, punctuation, and whitespace so near-identical items match. */
export function normalizeDecisionText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildDecisionDedupKey(
  type: DecisionItemType,
  text: string
): string {
  return createHash("sha256")
    .update(`${type}:${normalizeDecisionText(text)}`)
    .digest("hex");
}

export interface PreparedDecisionItem extends ExtractedDecisionItem {
  dedupKey: string;
}

/**
 * Deduplicate one extraction batch, keeping the highest-confidence copy of
 * each item.
 */
export function dedupeExtractedItems(
  items: ExtractedDecisionItem[]
): PreparedDecisionItem[] {
  const byKey = new Map<string, PreparedDecisionItem>();

  for (const item of items) {
    const dedupKey = buildDecisionDedupKey(item.type, item.text);
    const existing = byKey.get(dedupKey);
    if (
      !existing ||
      (item.confidence ?? 0) > (existing.confidence ?? 0)
    ) {
      byKey.set(dedupKey, { ...item, dedupKey });
    }
  }

  return [...byKey.values()];
}

/**
 * Drop items that already exist for the meeting, so reprocessing the same
 * transcript inserts nothing twice. The unique index on
 * (meeting_id, dedup_key) enforces the same rule in the database.
 */
export function filterNewDecisionItems(
  items: PreparedDecisionItem[],
  existingDedupKeys: Iterable<string>
): PreparedDecisionItem[] {
  const existing = new Set(existingDedupKeys);
  return items.filter((item) => !existing.has(item.dedupKey));
}

export interface OwnerCandidate {
  id: string;
  name: string;
  email: string;
}

/**
 * Link a suggested owner name to a workspace member. Only an unambiguous,
 * exact (case-insensitive) name or email match is linked; anything else
 * stays as a plain suggested name for the user to confirm.
 */
export function resolveDecisionOwner(
  ownerName: string | null | undefined,
  candidates: OwnerCandidate[]
): OwnerCandidate | null {
  const needle = ownerName?.trim().toLowerCase();
  if (!needle) return null;

  const matches = candidates.filter(
    (candidate) =>
      candidate.name.trim().toLowerCase() === needle ||
      candidate.email.trim().toLowerCase() === needle
  );

  return matches.length === 1 ? matches[0] : null;
}

export interface DecisionItemEdit {
  type?: DecisionItemType;
  text?: string;
  status?: DecisionItemStatus;
  ownerName?: string | null;
  ownerUserId?: string | null;
}

export interface DecisionItemUpdateFields {
  type: DecisionItemType;
  text: string;
  status: DecisionItemStatus;
  ownerName: string | null;
  ownerUserId: string | null;
  dedupKey: string;
  resolvedAt: Date | null;
  updatedAt: Date;
}

/**
 * Compute the full set of fields for an edit, keeping derived values
 * (dedup key, resolved timestamp) consistent with the edited item.
 */
export function buildDecisionItemUpdate(
  current: {
    type: DecisionItemType;
    text: string;
    status: DecisionItemStatus;
    ownerName: string | null;
    ownerUserId: string | null;
    resolvedAt: Date | null;
  },
  edit: DecisionItemEdit,
  now: Date = new Date()
): DecisionItemUpdateFields {
  const type = edit.type ?? current.type;
  const text = (edit.text ?? current.text).trim();
  const status = edit.status ?? current.status;

  return {
    type,
    text,
    status,
    ownerName:
      edit.ownerName === undefined
        ? current.ownerName
        : edit.ownerName?.trim() || null,
    ownerUserId:
      edit.ownerUserId === undefined ? current.ownerUserId : edit.ownerUserId,
    dedupKey: buildDecisionDedupKey(type, text),
    resolvedAt:
      status === "resolved" ? (current.resolvedAt ?? now) : null,
    updatedAt: now,
  };
}

export interface ExtractionOutcome {
  stored: number;
  failed: boolean;
}

/**
 * Run extraction and storage with full failure isolation: a provider error,
 * malformed output, or storage error is reported through `onError` and
 * turned into a zero-item outcome instead of propagating. This is what
 * guarantees the markdown summary survives an AI failure.
 */
export async function extractAndStoreDecisionItems(options: {
  extract: () => Promise<unknown>;
  store: (items: PreparedDecisionItem[]) => Promise<number>;
  onError?: (error: unknown) => void;
}): Promise<ExtractionOutcome> {
  try {
    const raw = await options.extract();
    const items = dedupeExtractedItems(parseDecisionExtraction(raw));
    if (items.length === 0) return { stored: 0, failed: false };
    const stored = await options.store(items);
    return { stored, failed: false };
  } catch (error) {
    options.onError?.(error);
    return { stored: 0, failed: true };
  }
}
