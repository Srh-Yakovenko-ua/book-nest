import type { BulkOwnershipTarget, OwnershipStatus } from "@app/shared";

import { describe, expect, it } from "vitest";

import { bulkOwnershipEligibility, bulkRemovalLabel } from "./bulk-ownership-eligibility";

const ONE_OF_EACH: readonly OwnershipStatus[] = [
  "none",
  "want_to_buy",
  "in_transit",
  "owned",
  "borrowed_from_someone",
  "lent_to_someone",
];

describe("bulkOwnershipEligibility", () => {
  it.each<{
    eligible: number;
    skipped: { loan: number; same: number; transit: number; transition: number };
    target: BulkOwnershipTarget;
  }>([
    {
      eligible: 1,
      skipped: { loan: 2, same: 1, transit: 1, transition: 1 },
      target: "want_to_buy",
    },
    {
      eligible: 2,
      skipped: { loan: 2, same: 1, transit: 1, transition: 0 },
      target: "owned",
    },
    {
      eligible: 2,
      skipped: { loan: 2, same: 1, transit: 1, transition: 0 },
      target: "none",
    },
  ])(
    "changes $eligible of one book per status to $target and names why the rest are skipped",
    ({ eligible, skipped, target }) => {
      expect(bulkOwnershipEligibility({ sources: ONE_OF_EACH, target })).toEqual({
        eligible,
        skipped,
      });
    },
  );

  it.each<{ source: OwnershipStatus; target: BulkOwnershipTarget }>([
    { source: "none", target: "want_to_buy" },
    { source: "none", target: "owned" },
    { source: "want_to_buy", target: "owned" },
    { source: "owned", target: "none" },
    { source: "want_to_buy", target: "none" },
  ])("allows a $source book to become $target", ({ source, target }) => {
    expect(bulkOwnershipEligibility({ sources: [source], target }).eligible).toBe(1);
  });

  it("counts every selected book, so repeated statuses add up", () => {
    const sources: OwnershipStatus[] = ["none", "want_to_buy", "none", "owned"];

    expect(bulkOwnershipEligibility({ sources, target: "owned" })).toEqual({
      eligible: 3,
      skipped: { loan: 0, same: 1, transit: 0, transition: 0 },
    });
  });

  it("skips an owned book that would move back to the wishlist as a disallowed transition", () => {
    expect(bulkOwnershipEligibility({ sources: ["owned"], target: "want_to_buy" })).toEqual({
      eligible: 0,
      skipped: { loan: 0, same: 0, transit: 0, transition: 1 },
    });
  });
});

describe("bulkRemovalLabel", () => {
  it.each<{ expected: string; selection: string; sources: readonly OwnershipStatus[] }>([
    {
      expected: "removeMixed",
      selection: "owned and wishlist books",
      sources: ["owned", "want_to_buy"],
    },
    {
      expected: "removeOwned",
      selection: "only owned books",
      sources: ["owned", "owned", "in_transit"],
    },
    {
      expected: "removeWishlist",
      selection: "only wishlist books",
      sources: ["want_to_buy", "none"],
    },
  ])("labels the removal $expected for $selection", ({ expected, sources }) => {
    expect(bulkRemovalLabel(sources)).toBe(expected);
  });

  it("keeps the neutral mixed label when the statuses of the selection are unknown", () => {
    expect(bulkRemovalLabel(null)).toBe("removeMixed");
  });
});
