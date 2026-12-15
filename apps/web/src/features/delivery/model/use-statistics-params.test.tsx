import type { SettingsView } from "@app/shared";
import type { ReactNode } from "react";

import { defaultUserProfileSettings } from "@app/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { NuqsTestingAdapter, type OnUrlUpdateFunction } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTestQueryClient } from "@/test-utils";

import { useStatisticsParams } from "./use-statistics-params";

let currentSearchParams = new URLSearchParams();

let settings: SettingsView = defaultUserProfileSettings;

const fetchMock = vi.fn((input: RequestInfo | URL) => {
  const url = String(input);
  if (url.includes("/api/profile/settings")) {
    return Promise.resolve(
      new Response(JSON.stringify(settings), {
        headers: { "Content-Type": "application/json" },
        status: 200,
      }),
    );
  }
  return Promise.reject(new Error(`unexpected ${url}`));
});

beforeEach(() => {
  settings = defaultUserProfileSettings;
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

vi.mock("next/navigation", () => ({
  useSearchParams: () => currentSearchParams,
}));

vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

function renderParams(searchParams = "", onUrlUpdate?: OnUrlUpdateFunction) {
  currentSearchParams = new URLSearchParams(searchParams);

  const queryClient = createTestQueryClient();

  return renderHook(() => useStatisticsParams(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>
        <NuqsTestingAdapter hasMemory onUrlUpdate={onUrlUpdate} searchParams={searchParams}>
          {children}
        </NuqsTestingAdapter>
      </QueryClientProvider>
    ),
  });
}

describe("useStatisticsParams", () => {
  it("opens on the current year", () => {
    const { result } = renderParams();

    expect(result.current.state.period).toBe("this_year");
    expect(result.current.periodRange.from).toMatch(/-01-01$/);
  });

  it("anchors today on the profile time zone, not the device one", async () => {
    vi.useFakeTimers({ now: new Date("2027-01-01T02:00:00.000Z"), toFake: ["Date"] });
    settings = { ...defaultUserProfileSettings, timezone: "America/New_York" };

    const { result } = renderParams();

    await waitFor(() => expect(result.current.today).toBe("2026-12-31"));
    expect(result.current.periodRange.from).toBe("2026-01-01");
  });

  it("moves today into the new year once midnight passes in the profile time zone", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-31T22:30:00.000Z"), toFake: ["Date"] });
    settings = { ...defaultUserProfileSettings, timezone: "Europe/Kyiv" };

    const { result } = renderParams();

    await waitFor(() => expect(result.current.today).toBe("2027-01-01"));
  });

  it("starts with the comparison off", () => {
    const { result } = renderParams();

    expect(result.current.compareMode).toBeNull();
    expect(result.current.canCompare).toBe(true);
  });

  it("cannot compare all time", async () => {
    const { result } = renderParams("?period=all_time");

    await waitFor(() => expect(result.current.state.period).toBe("all_time"));
    expect(result.current.canCompare).toBe(false);
    expect(result.current.queryParams).not.toHaveProperty("compare");
  });

  it("ignores a comparison mode that the period cannot support", async () => {
    const { result } = renderParams("?period=all_time&compare=previous_period");

    await waitFor(() => expect(result.current.state.period).toBe("all_time"));
    expect(result.current.compareMode).toBeNull();
  });

  it("switches the comparison to last year when the reader picks the year", async () => {
    const { result } = renderParams("?period=this_month&compare=previous_period");

    result.current.setPeriod("this_year");

    await waitFor(() => expect(result.current.state.period).toBe("this_year"));
    expect(result.current.compareMode).toBe("same_period_last_year");
  });

  it("turns the comparison off when the reader moves to all time", async () => {
    const { result } = renderParams("?period=this_month&compare=previous_period");

    result.current.setPeriod("all_time");

    await waitFor(() => expect(result.current.state.period).toBe("all_time"));
    expect(result.current.state.compare).toBeNull();
  });

  it("keeps the comparison off while switching periods when it was never on", async () => {
    const { result } = renderParams("?period=this_month");

    result.current.setPeriod("last_month");

    await waitFor(() => expect(result.current.state.period).toBe("last_month"));
    expect(result.current.compareMode).toBeNull();
  });

  it("clears a leftover custom range when a preset takes over", async () => {
    const { result } = renderParams("?period=custom&from=2026-03-01&to=2026-05-31");

    result.current.setPeriod("this_month");

    await waitFor(() => expect(result.current.state.period).toBe("this_month"));
    expect(result.current.state.from).toBe("");
    expect(result.current.state.to).toBe("");
  });

  it("stores a custom range and switches the preset with it", async () => {
    const { result } = renderParams();

    result.current.setCustomRange({ from: "2026-03-01", to: "2026-05-31" });

    await waitFor(() => expect(result.current.state.period).toBe("custom"));
    expect(result.current.queryParams).toMatchObject({ from: "2026-03-01", to: "2026-05-31" });
  });

  it("counts the filters without counting the period", async () => {
    const { result } = renderParams("?period=last_month&currency=EUR&store=Vivat");

    await waitFor(() => expect(result.current.filterCount).toBe(2));
    expect(result.current.hasActiveFilters).toBe(true);
  });

  it("clears every filter, the cancelled toggle included, in one URL update", async () => {
    const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
    const { result } = renderParams(
      "?period=last_month&currency=EUR&includeCancelled=true&orderState=received&store=Vivat",
      onUrlUpdate,
    );
    await waitFor(() => expect(result.current.filterCount).toBe(4));

    result.current.clearAllFilters();

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(1));
    expect(onUrlUpdate.mock.lastCall?.[0].searchParams.toString()).toBe("period=last_month");
    expect(result.current.filterCount).toBe(0);
  });

  it("keeps the budget currency apart from the display currency", async () => {
    const { result } = renderParams("?money=UAH");

    result.current.setBudgetCurrency("EUR");

    await waitFor(() => expect(result.current.budgetCurrency).toBe("EUR"));
    expect(result.current.requestedDisplayCurrency).toBe("UAH");
  });
});
