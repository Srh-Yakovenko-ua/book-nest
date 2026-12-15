import type { BookOrderStatisticsMeta } from "@app/shared";

import { defaultUserProfileSettings } from "@app/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { UseStatisticsParamsResult } from "../../model/use-statistics-params";

import { StatisticsToolbar } from "./statistics-toolbar";

const filterCopy = messages.common.filters;
const statisticsFilters = messages.delivery.statistics.filters;

const fetchMock = vi.fn((input: RequestInfo | URL) =>
  String(input).includes("/api/profile/settings")
    ? Promise.resolve(
        new Response(JSON.stringify(defaultUserProfileSettings), {
          headers: { "Content-Type": "application/json" },
        }),
      )
    : Promise.reject(new Error(`unexpected fetch ${String(input)}`)),
);

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const META: BookOrderStatisticsMeta = {
  activeSource: { isTruncated: false, loadedOrdersCount: 0, maxOrders: 5000 },
  comparisonPeriod: null,
  comparisonSource: null,
  currentPeriod: { from: "2026-01-01", to: "2026-08-21" },
  currentSource: { isTruncated: false, loadedOrdersCount: 0, maxOrders: 5000 },
};

function buildParams(
  overrides: Partial<UseStatisticsParamsResult> = {},
): UseStatisticsParamsResult {
  return {
    budgetCurrency: null,
    canCompare: true,
    clearAllFilters: vi.fn(),
    clearFilters: vi.fn(),
    compareMode: null,
    filterCount: 0,
    hasActiveFilters: false,
    periodRange: { from: "2026-01-01", to: "2026-08-21" },
    queryParams: { includeCancelled: "false" },
    requestedDisplayCurrency: null,
    setBudgetCurrency: vi.fn(),
    setCompareMode: vi.fn(),
    setCustomRange: vi.fn(),
    setDisplayCurrency: vi.fn(),
    setFilters: vi.fn(),
    setIncludeCancelled: vi.fn(),
    setPeriod: vi.fn(),
    state: {
      budgetCurrency: null,
      compare: null,
      currency: null,
      from: "",
      includeCancelled: false,
      money: null,
      orderState: null,
      period: "this_year",
      store: "",
      to: "",
    },
    today: "2026-08-21",
    ...overrides,
  };
}

describe("StatisticsToolbar", () => {
  it("spells out the exact period rather than just its name", () => {
    renderWithProviders(<StatisticsToolbar meta={META} params={buildParams()} stores={[]} />);

    expect(screen.getByText(/Період: 1 січня – 21 серпня 2026/)).toBeInTheDocument();
  });

  it("spells out the comparison period too", () => {
    renderWithProviders(
      <StatisticsToolbar
        meta={{
          ...META,
          comparisonPeriod: { from: "2025-01-01", mode: "same_period_last_year", to: "2025-08-21" },
        }}
        params={buildParams({ compareMode: "same_period_last_year" })}
        stores={[]}
      />,
    );

    expect(screen.getByText(/Порівняння: 1 січня – 21 серпня 2025/)).toBeInTheDocument();
  });

  it("says all time when the period has no lower bound", () => {
    renderWithProviders(
      <StatisticsToolbar
        meta={{ ...META, currentPeriod: { from: null, to: "2026-08-21" } }}
        params={buildParams({ canCompare: false })}
        stores={[]}
      />,
    );

    expect(screen.getByText("Період: за весь час")).toBeInTheDocument();
  });

  it("turns the comparison on with the mode that suits the period", async () => {
    const setCompareMode = vi.fn();
    renderWithProviders(
      <StatisticsToolbar meta={META} params={buildParams({ setCompareMode })} stores={[]} />,
    );

    await userEvent.click(screen.getByRole("switch", { name: "Порівняти" }));

    expect(setCompareMode).toHaveBeenCalledWith("same_period_last_year");
  });

  it("turns the comparison back off", async () => {
    const setCompareMode = vi.fn();
    renderWithProviders(
      <StatisticsToolbar
        meta={META}
        params={buildParams({ compareMode: "previous_period", setCompareMode })}
        stores={[]}
      />,
    );

    await userEvent.click(screen.getByRole("switch", { name: "Порівняти" }));

    expect(setCompareMode).toHaveBeenCalledWith(null);
  });

  it("blocks the comparison when the period cannot carry one", () => {
    renderWithProviders(
      <StatisticsToolbar meta={META} params={buildParams({ canCompare: false })} stores={[]} />,
    );

    expect(screen.getByRole("switch", { name: "Порівняти" })).toBeDisabled();
  });

  it("hides the comparator until the comparison is on", () => {
    renderWithProviders(<StatisticsToolbar meta={META} params={buildParams()} stores={[]} />);

    expect(screen.queryByRole("combobox", { name: "Із чим порівнювати" })).not.toBeInTheDocument();
  });

  it("offers the custom dates only for the custom preset", () => {
    const { rerender } = renderWithProviders(
      <StatisticsToolbar meta={META} params={buildParams()} stores={[]} />,
    );

    expect(screen.queryByLabelText("Від")).not.toBeInTheDocument();

    rerender(
      <StatisticsToolbar
        meta={META}
        params={buildParams({
          state: { ...buildParams().state, period: "custom" },
        })}
        stores={[]}
      />,
    );

    expect(screen.getByLabelText("Від")).toBeInTheDocument();
    expect(screen.getByLabelText("До")).toBeInTheDocument();
  });

  it("sets the custom start to the day picked in the calendar", async () => {
    const setCustomRange = vi.fn();
    renderWithProviders(
      <StatisticsToolbar
        meta={META}
        params={buildParams({
          setCustomRange,
          state: { ...buildParams().state, from: "2026-08-03", period: "custom", to: "2026-08-14" },
        })}
        stores={[]}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Від, 3 серпня 2026" }));
    await userEvent.click(
      within(screen.getByRole("grid")).getByRole("button", { name: /10-е серпня 2026/ }),
    );

    expect(setCustomRange).toHaveBeenCalledWith({ from: "2026-08-10", to: "2026-08-14" });
  });

  it("sets the custom end to the day picked in the calendar", async () => {
    const setCustomRange = vi.fn();
    renderWithProviders(
      <StatisticsToolbar
        meta={META}
        params={buildParams({
          setCustomRange,
          state: { ...buildParams().state, from: "2026-08-03", period: "custom", to: "2026-08-14" },
        })}
        stores={[]}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "До, 14 серпня 2026" }));
    await userEvent.click(
      within(screen.getByRole("grid")).getByRole("button", { name: /19-е серпня 2026/ }),
    );

    expect(setCustomRange).toHaveBeenCalledWith({ from: "2026-08-03", to: "2026-08-19" });
  });

  it("flags both custom dates against the alert when the range is reversed", () => {
    renderWithProviders(
      <StatisticsToolbar
        meta={META}
        params={buildParams({
          state: { ...buildParams().state, from: "2026-05-01", period: "custom", to: "2026-03-01" },
        })}
        stores={[]}
      />,
    );

    for (const name of ["Від, 1 травня 2026", "До, 1 березня 2026"]) {
      const picker = screen.getByRole("button", { name });
      expect(picker).toHaveAttribute("aria-invalid", "true");
      expect(picker).toHaveAccessibleDescription("Початок періоду має бути не пізніше за кінець.");
    }
  });

  it("leaves both custom dates unflagged when the range is in order", () => {
    renderWithProviders(
      <StatisticsToolbar
        meta={META}
        params={buildParams({
          state: { ...buildParams().state, from: "2026-03-01", period: "custom", to: "2026-05-01" },
        })}
        stores={[]}
      />,
    );

    for (const name of ["Від, 1 березня 2026", "До, 1 травня 2026"]) {
      const picker = screen.getByRole("button", { name });
      expect(picker).not.toHaveAttribute("aria-invalid", "true");
      expect(picker).not.toHaveAccessibleDescription(
        "Початок періоду має бути не пізніше за кінець.",
      );
    }
  });

  it("commits the cancelled toggle only with Apply, along with the other filters", async () => {
    const setFilters = vi.fn();
    const setIncludeCancelled = vi.fn();
    renderWithProviders(
      <StatisticsToolbar
        meta={META}
        params={buildParams({ setFilters, setIncludeCancelled })}
        stores={[]}
      />,
    );

    expect(
      screen.queryByRole("switch", { name: statisticsFilters.includeCancelled }),
    ).not.toBeInTheDocument();
    const sheet = await openFilterSheet();
    await userEvent.click(
      within(sheet).getByRole("switch", { name: statisticsFilters.includeCancelled }),
    );

    expect(setFilters).not.toHaveBeenCalled();

    await userEvent.click(within(sheet).getByRole("button", { name: filterCopy.apply }));

    expect(setFilters).toHaveBeenCalledExactlyOnceWith({
      currency: null,
      includeCancelled: true,
      orderState: null,
      store: "",
    });
    expect(setIncludeCancelled).not.toHaveBeenCalled();
  });

  it("resets the draft without committing it or closing the sheet", async () => {
    const setFilters = vi.fn();
    renderWithProviders(
      <StatisticsToolbar
        meta={META}
        params={buildParams({
          filterCount: 1,
          setFilters,
          state: { ...buildParams().state, includeCancelled: true },
        })}
        stores={[]}
      />,
    );

    const sheet = await openFilterSheet();
    expect(
      within(sheet).getByRole("switch", { name: statisticsFilters.includeCancelled }),
    ).toBeChecked();

    await userEvent.click(within(sheet).getByRole("button", { name: filterCopy.reset }));

    expect(
      within(sheet).getByRole("switch", { name: statisticsFilters.includeCancelled }),
    ).not.toBeChecked();
    expect(screen.getByRole("dialog", { name: filterCopy.title })).toBeInTheDocument();
    expect(setFilters).not.toHaveBeenCalled();
  });

  it("clears every chip, the cancelled one included, from the chip row", async () => {
    const clearAllFilters = vi.fn();
    const clearFilters = vi.fn();
    renderWithProviders(
      <StatisticsToolbar
        meta={META}
        params={buildParams({
          clearAllFilters,
          clearFilters,
          filterCount: 2,
          hasActiveFilters: true,
          state: { ...buildParams().state, includeCancelled: true, store: "Yakaboo" },
        })}
        stores={["Yakaboo"]}
      />,
    );

    expect(screen.getByText(statisticsFilters.chips.includeCancelled)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: filterCopy.clearAll }));

    expect(clearAllFilters).toHaveBeenCalledOnce();
    expect(clearFilters).not.toHaveBeenCalled();
  });

  it("keeps the toolbar reset on the narrowing filters only", async () => {
    const clearAllFilters = vi.fn();
    const clearFilters = vi.fn();
    renderWithProviders(
      <StatisticsToolbar
        meta={META}
        params={buildParams({
          clearAllFilters,
          clearFilters,
          filterCount: 2,
          hasActiveFilters: true,
          state: { ...buildParams().state, includeCancelled: true, store: "Yakaboo" },
        })}
        stores={["Yakaboo"]}
      />,
    );

    await userEvent.click(
      screen.getByRole("button", { name: messages.delivery.statistics.controls.resetFilters }),
    );

    expect(clearFilters).toHaveBeenCalledOnce();
    expect(clearAllFilters).not.toHaveBeenCalled();
  });

  it("offers a reset only while filters are on", () => {
    const { rerender } = renderWithProviders(
      <StatisticsToolbar meta={META} params={buildParams()} stores={[]} />,
    );

    expect(screen.queryByRole("button", { name: "Скинути фільтри" })).not.toBeInTheDocument();

    rerender(
      <StatisticsToolbar
        meta={META}
        params={buildParams({ filterCount: 1, hasActiveFilters: true })}
        stores={[]}
      />,
    );

    expect(screen.getByRole("button", { name: "Скинути фільтри" })).toBeInTheDocument();
  });
});

async function openFilterSheet(): Promise<HTMLElement> {
  await userEvent.click(screen.getByRole("button", { name: new RegExp(`^${filterCopy.trigger}`) }));
  return screen.findByRole("dialog", { name: filterCopy.title });
}
