import { describe, expect, it } from "vitest";

import { buildBulkActionResult, toBulkSkip } from "./bulk-action-result.js";

const BOOK_A = "22222222-2222-4222-8222-222222222201";
const BOOK_B = "22222222-2222-4222-8222-222222222202";
const BOOK_C = "22222222-2222-4222-8222-222222222203";

describe("toBulkSkip", () => {
  it("keeps a repeated status as already set without a detail", () => {
    expect(toBulkSkip("same-status")).toEqual({ reasonCode: "already_set" });
  });

  it.each([
    ["active-loan", "active_loan"],
    ["active-order", "active_order"],
    ["ambiguous-cycle", "ambiguous_cycle"],
    ["cycle-not-started", "cycle_not_started"],
    ["protected-loss", "protected_loss"],
    ["purchase-info-at-risk", "purchase_info_at_risk"],
    ["source-changed", "source_changed"],
    ["source-not-allowed", "source_not_allowed"],
  ] as const)("reports %s as not eligible with detail %s", (reason, detailCode) => {
    expect(toBulkSkip(reason)).toEqual({ detailCode, reasonCode: "not_eligible" });
  });
});

describe("buildBulkActionResult", () => {
  it("gives every requested book exactly one item in request order", () => {
    expect(
      buildBulkActionResult({
        changedBookIds: [BOOK_B],
        requestedBookIds: [BOOK_C, BOOK_B, BOOK_A, BOOK_C],
        skipByBookId: new Map([[BOOK_A, toBulkSkip("active-loan")]]),
      }),
    ).toEqual({
      affected: 1,
      items: [
        { bookId: BOOK_C, outcome: "skipped", reasonCode: "unavailable" },
        { bookId: BOOK_B, outcome: "succeeded" },
        {
          bookId: BOOK_A,
          detailCode: "active_loan",
          outcome: "skipped",
          reasonCode: "not_eligible",
        },
      ],
    });
  });
});
