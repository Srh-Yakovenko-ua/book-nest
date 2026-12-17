import { describe, expect, it } from "vitest";

import { deliveryScopeTotal } from "./delivery-scope-total";

describe("deliveryScopeTotal", () => {
  it("trusts the current unfiltered list over the summary", () => {
    expect(deliveryScopeTotal({ loadedCount: 0, summaryTotal: 3, unfilteredListTotal: 0 })).toBe(0);
    expect(deliveryScopeTotal({ loadedCount: 2, summaryTotal: 0, unfilteredListTotal: 2 })).toBe(2);
  });

  it("falls back to the summary while the list carries criteria", () => {
    expect(deliveryScopeTotal({ loadedCount: 0, summaryTotal: 4 })).toBe(4);
    expect(deliveryScopeTotal({ loadedCount: 0, summaryTotal: 0 })).toBe(0);
  });

  it("stays unknown while the summary is unknown", () => {
    expect(deliveryScopeTotal({ loadedCount: 5, summaryTotal: undefined })).toBeUndefined();
    expect(deliveryScopeTotal({ loadedCount: undefined, summaryTotal: undefined })).toBeUndefined();
  });

  it("never confirms an empty scope that loaded rows contradict", () => {
    expect(deliveryScopeTotal({ loadedCount: 2, summaryTotal: 0 })).toBeUndefined();
  });

  it("never sums or maxes the list into the summary", () => {
    expect(deliveryScopeTotal({ loadedCount: 9, summaryTotal: 3 })).toBe(3);
  });
});
