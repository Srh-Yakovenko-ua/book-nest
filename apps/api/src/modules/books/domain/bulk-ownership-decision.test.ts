import type { BulkOwnershipTarget, OwnershipStatus } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { BulkOwnershipSnapshot } from "./bulk-ownership-decision.js";

import { decideBulkOwnershipChange } from "./bulk-ownership-decision.js";

const NOW = new Date("2026-07-07T09:00:00.000Z");

type TransitionRow = { current: OwnershipStatus; target: BulkOwnershipTarget };

const ALLOWED_TRANSITIONS: TransitionRow[] = [
  { current: "none", target: "want_to_buy" },
  { current: "none", target: "owned" },
  { current: "want_to_buy", target: "owned" },
  { current: "want_to_buy", target: "none" },
  { current: "owned", target: "none" },
];

function snapshot(overrides: Partial<BulkOwnershipSnapshot> = {}): BulkOwnershipSnapshot {
  return {
    hasActiveLoan: false,
    hasActiveOrderItem: false,
    hasPurchaseInfo: false,
    ownershipStatus: "none",
    ...overrides,
  };
}

describe("decideBulkOwnershipChange skips", () => {
  it.each(["want_to_buy", "owned", "none"] as const)(
    "skips a book already at %s as same-status",
    (target) => {
      const decision = decideBulkOwnershipChange({
        now: NOW,
        snapshot: snapshot({ ownershipStatus: target }),
        target,
      });

      expect(decision).toEqual({ outcome: "skip", reason: "same-status" });
    },
  );

  it.each([
    { current: "owned", target: "want_to_buy" },
    { current: "in_transit", target: "want_to_buy" },
    { current: "borrowed_from_someone", target: "want_to_buy" },
    { current: "lent_to_someone", target: "want_to_buy" },
    { current: "in_transit", target: "owned" },
    { current: "borrowed_from_someone", target: "owned" },
    { current: "lent_to_someone", target: "owned" },
    { current: "in_transit", target: "none" },
    { current: "borrowed_from_someone", target: "none" },
    { current: "lent_to_someone", target: "none" },
  ] satisfies TransitionRow[])("never moves a $current book to $target", ({ current, target }) => {
    const decision = decideBulkOwnershipChange({
      now: NOW,
      snapshot: snapshot({ ownershipStatus: current }),
      target,
    });

    expect(decision).toEqual({ outcome: "skip", reason: "source-not-allowed" });
  });

  it.each(ALLOWED_TRANSITIONS)(
    "skips $current to $target while the book has an active loan",
    ({ current, target }) => {
      const decision = decideBulkOwnershipChange({
        now: NOW,
        snapshot: snapshot({ hasActiveLoan: true, ownershipStatus: current }),
        target,
      });

      expect(decision).toEqual({ outcome: "skip", reason: "active-loan" });
    },
  );

  it.each(ALLOWED_TRANSITIONS)(
    "skips $current to $target while the book sits in an active order",
    ({ current, target }) => {
      const decision = decideBulkOwnershipChange({
        now: NOW,
        snapshot: snapshot({ hasActiveOrderItem: true, ownershipStatus: current }),
        target,
      });

      expect(decision).toEqual({ outcome: "skip", reason: "active-order" });
    },
  );

  it.each([
    { current: "none", target: "owned" },
    { current: "want_to_buy", target: "owned" },
    { current: "want_to_buy", target: "none" },
    { current: "owned", target: "none" },
  ] satisfies TransitionRow[])(
    "skips $current to $target when it would delete saved purchase info",
    ({ current, target }) => {
      const decision = decideBulkOwnershipChange({
        now: NOW,
        snapshot: snapshot({ hasPurchaseInfo: true, ownershipStatus: current }),
        target,
      });

      expect(decision).toEqual({ outcome: "skip", reason: "purchase-info-at-risk" });
    },
  );
});

describe("decideBulkOwnershipChange applies", () => {
  it.each([
    { current: "none", kind: "want-to-buy", purchaseInfo: undefined, target: "want_to_buy" },
    { current: "none", kind: "mark-owned", purchaseInfo: "delete", target: "owned" },
    { current: "want_to_buy", kind: "mark-owned", purchaseInfo: "delete", target: "owned" },
    {
      current: "want_to_buy",
      kind: "remove-from-wishlist",
      purchaseInfo: "delete",
      target: "none",
    },
    { current: "owned", kind: "remove-owned", purchaseInfo: "delete", target: "none" },
  ] as const)("applies $current to $target as $kind", ({ current, kind, purchaseInfo, target }) => {
    const decision = decideBulkOwnershipChange({
      now: NOW,
      snapshot: snapshot({ ownershipStatus: current }),
      target,
    });

    expect(decision).toEqual({
      kind,
      outcome: "apply",
      patch: {
        book: expect.objectContaining({ ownershipStatus: target }),
        purchaseInfo,
      },
    });
  });

  it("adds to the wishlist even when the book keeps purchase info", () => {
    const decision = decideBulkOwnershipChange({
      now: NOW,
      snapshot: snapshot({ hasPurchaseInfo: true, ownershipStatus: "none" }),
      target: "want_to_buy",
    });

    expect(decision).toMatchObject({ kind: "want-to-buy", outcome: "apply" });
  });
});

describe("decideBulkOwnershipChange with an expected source", () => {
  it.each(["want_to_buy", "owned", "in_transit"] as const)(
    "skips a %s book as source-changed, even when it already sits at the target",
    (ownershipStatus) => {
      const decision = decideBulkOwnershipChange({
        expectedSource: "none",
        now: NOW,
        snapshot: snapshot({ ownershipStatus }),
        target: "owned",
      });

      expect(decision).toEqual({ outcome: "skip", reason: "source-changed" });
    },
  );

  it("applies the change to a book that still has no ownership status", () => {
    const decision = decideBulkOwnershipChange({
      expectedSource: "none",
      now: NOW,
      snapshot: snapshot(),
      target: "owned",
    });

    expect(decision).toMatchObject({ kind: "mark-owned", outcome: "apply" });
  });
});
