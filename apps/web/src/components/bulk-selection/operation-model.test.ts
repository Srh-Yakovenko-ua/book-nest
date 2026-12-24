import { describe, expect, it } from "vitest";

import type { BulkItemResult, BulkOutcome } from "./operation-model";

import {
  countOutcomes,
  mergeResults,
  partitionResults,
  retryableIds,
  settledIds,
} from "./operation-model";

function item(id: string, outcome: BulkOutcome): BulkItemResult {
  return { id, outcome, proof: "response" };
}

function many(prefix: string, outcome: BulkOutcome, count: number) {
  return Array.from({ length: count }, (_, index) => item(`${prefix}${index}`, outcome));
}

describe("partitionResults", () => {
  it("reports every requested item once and drops foreign ones", () => {
    const items = partitionResults({
      items: [item("a", "changed"), item("foreign", "changed")],
      requestedIds: ["a", "b", "a"],
    });

    expect(items).toEqual([
      item("a", "changed"),
      { id: "b", outcome: "unknown", proof: "unconfirmed" },
    ]);
  });

  it("treats contradicting entries for one item as unknown", () => {
    const items = partitionResults({
      items: [item("a", "changed"), item("a", "failed")],
      requestedIds: ["a"],
    });

    expect(countOutcomes(items).unknown).toBe(1);
  });
});

describe("settledIds", () => {
  it("settles changed, satisfied and unavailable items only", () => {
    const items = [
      ...many("changed", "changed", 6),
      ...many("already", "already", 1),
      ...many("skipped", "skipped", 2),
      ...many("unknown", "unknown", 1),
    ];
    expect(settledIds(items)).toHaveLength(7);

    const withUnavailable = [
      ...many("changed", "changed", 6),
      ...many("skipped", "skipped", 2),
      ...many("failed", "failed", 1),
      ...many("gone", "unavailable", 1),
    ];
    expect(settledIds(withUnavailable)).toHaveLength(7);
  });
});

describe("retryableIds", () => {
  it("never offers unknown or deterministic failures for a retry", () => {
    const items: BulkItemResult[] = [
      { ...item("a", "failed"), isRetryable: true },
      item("b", "failed"),
      item("c", "unknown"),
      item("d", "skipped"),
    ];

    expect(retryableIds(items)).toEqual(["a"]);
  });
});

describe("mergeResults", () => {
  it("replaces only the items that were checked", () => {
    const items = [item("a", "changed"), item("b", "unknown")];

    expect(mergeResults(items, [item("b", "already")])).toEqual([
      item("a", "changed"),
      item("b", "already"),
    ]);
  });
});
