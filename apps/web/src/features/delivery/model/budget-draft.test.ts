import type { BookBudgetOverview, BookBudgetUpcomingChange } from "@app/shared";

import { describe, expect, it } from "vitest";

import {
  budgetAmountsAt,
  budgetChanges,
  carriesBudgetChanges,
  invalidBudgetCurrencies,
} from "./budget-draft";

const MONTHS = {
  august: "2026-08-01",
  december: "2026-12-01",
  october: "2026-10-01",
  september: "2026-09-01",
} as const;

function uahOverview(upcomingChanges: BookBudgetUpcomingChange[]): BookBudgetOverview {
  return {
    budgets: [
      {
        currency: "UAH",
        currentMonth: {
          budget: 9000,
          daysInMonth: 31,
          deliveryShareOfBudgetPercent: null,
          elapsedDays: 22,
          forecast: null,
          isForecastComplete: true,
          month: MONTHS.august,
          outlook: "on_track",
          projectedOverage: null,
          projectedRemaining: 0,
          remaining: 9000,
          remainingSigned: 9000,
          spentToDate: 0,
          usedPercent: 0,
          validFromMonth: MONTHS.august,
          validToMonth: upcomingChanges[0]?.effectiveFromMonth ?? null,
        },
        spendCoverage: {
          ordersCount: 0,
          ordersWithoutResolvedAmount: 0,
          ordersWithResolvedAmount: 0,
        },
        upcomingChanges,
      },
    ],
    month: MONTHS.august,
  };
}

const SCHEDULED = uahOverview([
  { effectiveFromMonth: MONTHS.september, kind: "change", monthlyAmount: 12000 },
  { effectiveFromMonth: MONTHS.december, kind: "stop", monthlyAmount: null },
]);

describe("budgetAmountsAt", () => {
  it.each([
    { expected: "9000", month: MONTHS.august },
    { expected: "12000", month: MONTHS.september },
    { expected: "12000", month: MONTHS.october },
    { expected: "", month: MONTHS.december },
  ])("reads $expected for $month", ({ expected, month }) => {
    expect(budgetAmountsAt({ month, overview: SCHEDULED }).UAH).toBe(expected);
  });
});

describe("budgetChanges", () => {
  const month = MONTHS.august;
  const opened = budgetAmountsAt({ month, overview: SCHEDULED });

  it("is empty for the same amount written another way", () => {
    const amounts = { ...opened, UAH: "9000.00" };

    expect(budgetChanges({ amounts, month, overview: SCHEDULED })).toEqual([]);
  });

  it("carries only the currencies that moved", () => {
    expect(
      budgetChanges({ amounts: { ...opened, USD: "80" }, month, overview: SCHEDULED }),
    ).toEqual([{ action: "set", currency: "USD", monthlyAmount: 80 }]);
    expect(budgetChanges({ amounts: { ...opened, UAH: "" }, month, overview: SCHEDULED })).toEqual([
      { action: "stop", currency: "UAH" },
    ]);
  });
});

describe("carriesBudgetChanges", () => {
  it("recognises a saved amount and a stopped currency", () => {
    const at = { month: MONTHS.august, overview: SCHEDULED };

    expect(
      carriesBudgetChanges({
        ...at,
        changes: [
          { action: "set", currency: "UAH", monthlyAmount: 9000 },
          { action: "stop", currency: "USD" },
        ],
      }),
    ).toBe(true);
    expect(
      carriesBudgetChanges({
        ...at,
        changes: [{ action: "set", currency: "UAH", monthlyAmount: 9500 }],
      }),
    ).toBe(false);
  });
});

describe("invalidBudgetCurrencies", () => {
  it("names the currencies outside the limits and skips blank ones", () => {
    expect(invalidBudgetCurrencies({ EUR: "", UAH: "0", USD: "100000000" })).toEqual([
      "UAH",
      "USD",
    ]);
  });
});
