export type BulkItemResult = {
  id: string;
  isRetryable?: boolean;
  outcome: BulkOutcome;
  proof: "not-attempted" | "readback" | "response" | "unconfirmed";
  reason?: string;
};

export type BulkOutcome = "already" | "changed" | "failed" | "skipped" | "unavailable" | "unknown";

export type BulkOutcomeCounts = Record<BulkOutcome, number>;

const SETTLED_OUTCOMES: ReadonlySet<BulkOutcome> = new Set<BulkOutcome>([
  "already",
  "changed",
  "unavailable",
]);

export const NAMED_OUTCOMES = [
  "skipped",
  "failed",
  "unknown",
] as const satisfies readonly BulkOutcome[];

export function countOutcomes(items: readonly BulkItemResult[]): BulkOutcomeCounts {
  const counts: BulkOutcomeCounts = {
    already: 0,
    changed: 0,
    failed: 0,
    skipped: 0,
    unavailable: 0,
    unknown: 0,
  };
  for (const { outcome } of items) counts[outcome] += 1;
  return counts;
}

export function idsWithOutcome(
  items: readonly BulkItemResult[],
  outcome: BulkOutcome,
): readonly string[] {
  return items.flatMap((item) => (item.outcome === outcome ? [item.id] : []));
}

export function mergeResults(
  items: readonly BulkItemResult[],
  updates: readonly BulkItemResult[],
): BulkItemResult[] {
  const updateById = new Map(updates.map((update) => [update.id, update]));
  return items.map((item) => updateById.get(item.id) ?? item);
}

export function namedIds(items: readonly BulkItemResult[]): string[] {
  return NAMED_OUTCOMES.flatMap((outcome) => idsWithOutcome(items, outcome));
}

export function partitionResults({
  items,
  requestedIds,
}: {
  items: readonly BulkItemResult[];
  requestedIds: readonly string[];
}): BulkItemResult[] {
  const reported = new Map<string, BulkItemResult[]>();
  for (const item of items) reported.set(item.id, [...(reported.get(item.id) ?? []), item]);

  return uniqueIds(requestedIds).map((id) => {
    const [first, ...others] = reported.get(id) ?? [];
    if (first === undefined || others.some(({ outcome }) => outcome !== first.outcome)) {
      return unknownResult(id);
    }
    return first;
  });
}

export function resultsOf(
  ids: readonly string[],
  result: Omit<BulkItemResult, "id">,
): BulkItemResult[] {
  return ids.map((id) => ({ id, ...result }));
}

export function retryableIds(items: readonly BulkItemResult[]): readonly string[] {
  return items.flatMap(({ id, isRetryable, outcome }) =>
    outcome === "failed" && isRetryable === true ? [id] : [],
  );
}

export function settledIds(items: readonly BulkItemResult[]): readonly string[] {
  return items.flatMap(({ id, outcome }) => (SETTLED_OUTCOMES.has(outcome) ? [id] : []));
}

export function uniqueIds(ids: readonly string[]): string[] {
  return [...new Set(ids)];
}

export function unknownResult(id: string): BulkItemResult {
  return { id, outcome: "unknown", proof: "unconfirmed" };
}
