import { describe, expect, it } from "vitest";

import type { StoredReturnMarker } from "./list-return-plan.js";

import { classifyReturnItems } from "./list-return-plan.js";

const NOW = new Date("2026-12-19T12:00:00.000Z");
const LATER = new Date("2026-12-20T12:00:00.000Z");
const EARLIER = new Date("2026-12-18T12:00:00.000Z");

const BOOK = {
  dune: "11111111-1111-4111-8111-111111111111",
  emma: "22222222-2222-4222-8222-222222222222",
  ivanhoe: "33333333-3333-4333-8333-333333333333",
  solaris: "44444444-4444-4444-8444-444444444444",
} as const;

function classify({
  markers = [],
  memberBookIds = [],
  ownedBookIds = Object.values(BOOK),
  tokenHash = "hash-current",
}: {
  markers?: StoredReturnMarker[];
  memberBookIds?: string[];
  ownedBookIds?: string[];
  tokenHash?: string;
}) {
  return classifyReturnItems({
    items: [{ bookId: BOOK.dune, tokenHash }],
    markerByBookId: new Map(markers.map((stored) => [stored.bookId, stored])),
    memberBookIds: new Set(memberBookIds),
    now: NOW,
    ownedBookIds: new Set(ownedBookIds),
  });
}

function marker(overrides: Partial<StoredReturnMarker> & { bookId: string }): StoredReturnMarker {
  return { expiresAt: LATER, position: 3, tokenHash: "hash-current", ...overrides };
}

describe("classifyReturnItems", () => {
  it("makes a book with a live matching marker a candidate at the stored position", () => {
    const plan = classify({ markers: [marker({ bookId: BOOK.dune, position: 7 })] });

    expect(plan).toEqual({
      alreadyPresentBookIds: [],
      candidates: [{ bookId: BOOK.dune, position: 7 }],
      rejected: [],
    });
  });

  it("rejects a book the reader no longer owns as unavailable even with a matching marker", () => {
    const plan = classify({ markers: [marker({ bookId: BOOK.dune })], ownedBookIds: [] });

    expect(plan.rejected).toEqual([{ bookId: BOOK.dune, reason: "unavailable" }]);
  });

  it("reports a book that is back in the list as already present", () => {
    const plan = classify({ memberBookIds: [BOOK.dune] });

    expect(plan.alreadyPresentBookIds).toEqual([BOOK.dune]);
    expect(plan.rejected).toEqual([]);
  });

  it("rejects a book without a marker as consumed", () => {
    const plan = classify({});

    expect(plan.rejected).toEqual([{ bookId: BOOK.dune, reason: "consumed" }]);
  });

  it("rejects a token that no longer matches the stored marker as stale", () => {
    const plan = classify({
      markers: [marker({ bookId: BOOK.dune })],
      tokenHash: "hash-of-an-older-removal",
    });

    expect(plan.rejected).toEqual([{ bookId: BOOK.dune, reason: "stale" }]);
  });

  it("rejects a matching token whose marker has expired", () => {
    const plan = classify({ markers: [marker({ bookId: BOOK.dune, expiresAt: EARLIER })] });

    expect(plan.rejected).toEqual([{ bookId: BOOK.dune, reason: "expired" }]);
  });

  it("treats a marker expiring exactly now as expired", () => {
    const plan = classify({ markers: [marker({ bookId: BOOK.dune, expiresAt: NOW })] });

    expect(plan.rejected).toEqual([{ bookId: BOOK.dune, reason: "expired" }]);
  });

  it("reports a mismatched token on an expired marker as stale", () => {
    const plan = classify({
      markers: [marker({ bookId: BOOK.dune, expiresAt: EARLIER })],
      tokenHash: "hash-of-an-older-removal",
    });

    expect(plan.rejected).toEqual([{ bookId: BOOK.dune, reason: "stale" }]);
  });

  it("sorts a mixed request into its buckets in request order", () => {
    const plan = classifyReturnItems({
      items: [
        { bookId: BOOK.solaris, tokenHash: "hash-solaris" },
        { bookId: BOOK.emma, tokenHash: "hash-emma" },
        { bookId: BOOK.ivanhoe, tokenHash: "hash-ivanhoe" },
        { bookId: BOOK.dune, tokenHash: "hash-dune" },
      ],
      markerByBookId: new Map([
        [BOOK.dune, marker({ bookId: BOOK.dune, position: 1, tokenHash: "hash-dune" })],
        [BOOK.solaris, marker({ bookId: BOOK.solaris, position: 5, tokenHash: "hash-solaris" })],
      ]),
      memberBookIds: new Set([BOOK.ivanhoe]),
      now: NOW,
      ownedBookIds: new Set([BOOK.dune, BOOK.ivanhoe, BOOK.solaris]),
    });

    expect(plan).toEqual({
      alreadyPresentBookIds: [BOOK.ivanhoe],
      candidates: [
        { bookId: BOOK.solaris, position: 5 },
        { bookId: BOOK.dune, position: 1 },
      ],
      rejected: [{ bookId: BOOK.emma, reason: "unavailable" }],
    });
  });
});
