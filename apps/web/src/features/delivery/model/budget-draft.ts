import type {
  BookBudgetOverview,
  BookBudgetStatus,
  Currency,
  Nullable,
  SaveBookBudgetsChange,
} from "@app/shared";

import { CurrencySchema, MonthlyBudgetAmountSchema } from "@app/shared";
import { isAfter, isBefore, parseISO } from "date-fns";

export type BudgetAmounts = Record<Currency, string>;

type BudgetMonthScope = { month: string; overview: BookBudgetOverview };

export function budgetAmountsAt({ month, overview }: BudgetMonthScope): BudgetAmounts {
  const read = (currency: Currency) => String(budgetAmountAt({ currency, month, overview }) ?? "");
  return { EUR: read("EUR"), UAH: read("UAH"), USD: read("USD") };
}

export function budgetChanges({
  amounts,
  month,
  overview,
}: BudgetMonthScope & { amounts: BudgetAmounts }): SaveBookBudgetsChange[] {
  return CurrencySchema.options.flatMap((currency): SaveBookBudgetsChange[] => {
    const raw = amounts[currency].trim();
    const saved = budgetAmountAt({ currency, month, overview });
    if (raw === "") return saved === null ? [] : [{ action: "stop", currency }];
    const monthlyAmount = Number(raw);
    return monthlyAmount === saved ? [] : [{ action: "set", currency, monthlyAmount }];
  });
}

export function carriesBudgetChanges({
  changes,
  month,
  overview,
}: BudgetMonthScope & { changes: readonly SaveBookBudgetsChange[] }): boolean {
  return changes.every((change) => {
    const expected = change.action === "set" ? change.monthlyAmount : null;
    return budgetAmountAt({ currency: change.currency, month, overview }) === expected;
  });
}

export function invalidBudgetCurrencies(amounts: BudgetAmounts): Currency[] {
  return CurrencySchema.options.filter((currency) => {
    const raw = amounts[currency].trim();
    return raw !== "" && !MonthlyBudgetAmountSchema.safeParse(Number(raw)).success;
  });
}

function amountCovering({
  month,
  status: { currentMonth, upcomingChanges },
}: {
  month: string;
  status: BookBudgetStatus;
}): Nullable<number> {
  const asked = parseISO(month);
  const latestChange = upcomingChanges
    .filter(({ effectiveFromMonth }) => !isAfter(parseISO(effectiveFromMonth), asked))
    .at(-1);
  if (latestChange !== undefined) return latestChange.monthlyAmount;
  if (currentMonth === null) return null;
  const { budget, validToMonth } = currentMonth;
  return validToMonth === null || isBefore(asked, parseISO(validToMonth)) ? budget : null;
}

function budgetAmountAt({
  currency,
  month,
  overview,
}: BudgetMonthScope & { currency: Currency }): Nullable<number> {
  const status = overview.budgets.find((entry) => entry.currency === currency);
  return status === undefined ? null : amountCovering({ month, status });
}
