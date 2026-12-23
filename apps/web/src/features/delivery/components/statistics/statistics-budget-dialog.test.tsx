import "@testing-library/jest-dom/vitest";

import type { BookBudgetOverview, SettingsView } from "@app/shared";

import { defaultUserProfileSettings } from "@app/shared";
import { toast } from "sonner";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import type { StatisticsScopeState } from "../../model/statistics-scope-state";

import { StatisticsBudgetDialog } from "./statistics-budget-dialog";

const TODAY = new Date(2026, 7, 22, 9, 0, 0);

const PROGRESS = {
  budget: 9000,
  daysInMonth: 31,
  deliveryShareOfBudgetPercent: null,
  elapsedDays: 22,
  forecast: null,
  isForecastComplete: true,
  month: "2026-08-01",
  outlook: "on_track",
  projectedOverage: null,
  projectedRemaining: 0,
  remaining: 9000,
  remainingSigned: 9000,
  spentToDate: 0,
  usedPercent: 0,
  validFromMonth: "2026-08-01",
  validToMonth: null,
} satisfies NonNullable<BookBudgetOverview["budgets"][number]["currentMonth"]>;

const EMPTY_COVERAGE = {
  ordersCount: 0,
  ordersWithoutResolvedAmount: 0,
  ordersWithResolvedAmount: 0,
};

const OVERVIEW: BookBudgetOverview = {
  budgets: [
    {
      currency: "UAH",
      currentMonth: PROGRESS,
      spendCoverage: EMPTY_COVERAGE,
      upcomingChanges: [],
    },
    {
      currency: "USD",
      currentMonth: { ...PROGRESS, budget: 80, remaining: 80, remainingSigned: 80 },
      spendCoverage: {
        ordersCount: 0,
        ordersWithoutResolvedAmount: 0,
        ordersWithResolvedAmount: 0,
      },
      upcomingChanges: [],
    },
  ],
  month: "2026-08-01",
};

const TOKYO_PROFILE = {
  now: "2026-08-31T16:00:00.000Z",
  settings: { ...defaultUserProfileSettings, timezone: "Asia/Tokyo" } satisfies SettingsView,
};

const copy = messages.delivery.statistics.budget;
const fetchMock = vi.fn();

let respondToOverview: () => Response;
let respondToSave: () => Response;
let settingsGate: Promise<SettingsView>;

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

function amountInput(currency: string) {
  return screen.getByLabelText(`Бюджет, ${currency}`);
}

function budgetDialog({
  open,
  overview,
}: {
  open: boolean;
  overview: BookBudgetOverview | undefined;
}) {
  return <StatisticsBudgetDialog onOpenChange={vi.fn()} open={open} scope={scopeOf(overview)} />;
}

function holdProfileSettings(): (settings: SettingsView) => void {
  let release: (settings: SettingsView) => void = () => undefined;
  settingsGate = new Promise((resolve) => {
    release = resolve;
  });
  return release;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function monthField() {
  return screen.getByRole("button", { name: "Застосувати з" });
}

async function pickMonth(month: string) {
  await userEvent.click(monthField());
  await userEvent.click(screen.getByRole("button", { name: month }));
}

function postCall(path: string) {
  return fetchMock.mock.calls.find(
    ([url, init]) => String(url).includes(path) && (init?.method ?? "GET").toUpperCase() === "POST",
  ) as [string, RequestInit] | undefined;
}

function postPayload(path: string) {
  const call = postCall(path);
  return call === undefined ? undefined : (JSON.parse(String(call[1].body)) as unknown);
}

function renderDialog(overview: BookBudgetOverview = OVERVIEW) {
  return renderWithProviders(budgetDialog({ open: true, overview }));
}

async function save() {
  await userEvent.click(saveButton());
}

function saveButton() {
  return screen.getByRole("button", { name: "Зберегти бюджет" });
}

function scopeOf(
  overview: BookBudgetOverview | undefined,
  overrides: Partial<StatisticsScopeState<BookBudgetOverview>> = {},
): StatisticsScopeState<BookBudgetOverview> {
  return {
    data: overview,
    isInitialError: false,
    isLoading: overview === undefined,
    isRefetchError: false,
    isRefreshing: false,
    isUpdating: false,
    retry: vi.fn(),
    ...overrides,
  };
}

async function typeAmount(currency: string, amount: string) {
  await userEvent.clear(amountInput(currency));
  await userEvent.type(amountInput(currency), amount);
}

function withUahBudget(budget: number): BookBudgetOverview {
  return {
    ...OVERVIEW,
    budgets: OVERVIEW.budgets.map((status) =>
      status.currency === "UAH" ? { ...status, currentMonth: { ...PROGRESS, budget } } : status,
    ),
  };
}

beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
});

afterAll(() => {
  vi.useRealTimers();
});

beforeEach(() => {
  vi.setSystemTime(TODAY);
  respondToOverview = () => jsonResponse(OVERVIEW);
  respondToSave = () => jsonResponse(OVERVIEW);
  settingsGate = Promise.resolve(defaultUserProfileSettings);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.includes("/api/profile/settings"))
      return settingsGate.then((settings) => jsonResponse(settings));
    if (url.includes("/api/delivery/budgets") && method === "POST")
      return Promise.resolve(respondToSave());
    if (url.includes("/api/delivery/budgets") && method === "GET")
      return Promise.resolve(respondToOverview());
    return Promise.reject(new Error(`unexpected ${method} ${url}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("StatisticsBudgetDialog month", () => {
  it("names the month rather than a single day", () => {
    renderDialog();

    expect(monthField()).toHaveTextContent("серпень 2026");
  });

  it("offers months instead of days and keeps the past out of reach", async () => {
    renderDialog();

    await userEvent.click(monthField());

    expect(screen.queryByRole("grid")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "липень" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "вересень" })).toBeEnabled();
  });

  it("sends the picked month as the first day of that month", async () => {
    renderDialog();

    await typeAmount("UAH", "12000");
    await pickMonth("вересень");
    await save();

    await waitFor(() => expect(postPayload("/api/delivery/budgets")).toBeDefined());
    expect(postPayload("/api/delivery/budgets")).toMatchObject({
      effectiveFromMonth: "2026-09-01",
    });
  });

  it("spells out the month the change starts from", async () => {
    renderDialog();

    expect(screen.getByText("Зміни застосуються із серпня 2026.")).toBeInTheDocument();

    await pickMonth("вересень");

    expect(screen.getByText("Зміни застосуються із вересня 2026.")).toBeInTheDocument();
  });

  it("re-reads the amounts of the month the reader moved to", async () => {
    renderDialog({
      budgets: [
        {
          currency: "UAH",
          currentMonth: { ...PROGRESS, validToMonth: "2026-09-01" },
          spendCoverage: {
            ordersCount: 0,
            ordersWithoutResolvedAmount: 0,
            ordersWithResolvedAmount: 0,
          },
          upcomingChanges: [],
        },
      ],
      month: "2026-08-01",
    });

    expect(amountInput("UAH")).toHaveValue(9000);

    await pickMonth("вересень");

    expect(amountInput("UAH")).toHaveValue(null);
  });

  it("keeps an amount the reader typed when the month moves", async () => {
    renderDialog();

    await userEvent.clear(amountInput("UAH"));
    await userEvent.type(amountInput("UAH"), "12000");
    await pickMonth("вересень");

    expect(amountInput("UAH")).toHaveValue(12000);
  });

  it("starts the budget month from the profile's current month", async () => {
    vi.setSystemTime("2026-08-31T22:30:00.000Z");
    renderDialog();

    expect(monthField()).toHaveTextContent("вересень 2026");

    await userEvent.click(monthField());

    expect(screen.getByRole("button", { name: "серпень" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "вересень" })).toBeEnabled();
  });
});

describe("StatisticsBudgetDialog stopping a currency", () => {
  it("stops the currency whose amount the reader cleared", async () => {
    renderDialog();

    await userEvent.clear(amountInput("USD"));
    await save();

    await waitFor(() => expect(postCall("/api/delivery/budgets/save")).toBeDefined());
    expect(postPayload("/api/delivery/budgets/save")).toMatchObject({
      changes: expect.arrayContaining([{ action: "stop", currency: "USD" }]),
      effectiveFromMonth: "2026-08-01",
    });
  });

  it("saves every currency of one edit as a single request", async () => {
    renderDialog();

    await userEvent.clear(amountInput("USD"));
    await save();

    await waitFor(() => expect(postCall("/api/delivery/budgets/save")).toBeDefined());
    expect(
      fetchMock.mock.calls.filter(
        ([url, init]) =>
          String(url).includes("/api/delivery/budgets") &&
          (init?.method ?? "GET").toUpperCase() === "POST",
      ),
    ).toHaveLength(1);
  });

  it("leaves the currencies that still carry an amount alone", async () => {
    renderDialog();

    await userEvent.clear(amountInput("USD"));
    await save();

    await waitFor(() => expect(postCall("/api/delivery/budgets/save")).toBeDefined());
    expect(postPayload("/api/delivery/budgets/save")).toEqual({
      changes: [{ action: "stop", currency: "USD" }],
      effectiveFromMonth: "2026-08-01",
    });
  });

  it("has nothing to save while a currency was empty all along", () => {
    renderDialog({
      budgets: [
        {
          currency: "UAH",
          currentMonth: PROGRESS,
          spendCoverage: EMPTY_COVERAGE,
          upcomingChanges: [],
        },
      ],
      month: "2026-08-01",
    });

    expect(saveButton()).toBeDisabled();
    expect(screen.getByText(messages.common.form.noChanges)).toBeInTheDocument();
  });

  it("labels every amount by its currency without printing a symbol", () => {
    renderDialog();

    expect(amountInput("UAH")).toHaveValue(9000);
    expect(amountInput("EUR")).toHaveValue(null);
    expect(screen.getByText("Не вказуйте суму для валют без бюджету.")).toBeInTheDocument();
  });
});

describe("StatisticsBudgetDialog opening", () => {
  it("fills the amounts that loaded while it was still closed", () => {
    const { rerender } = renderWithProviders(budgetDialog({ open: false, overview: undefined }));

    rerender(budgetDialog({ open: true, overview: OVERVIEW }));

    expect(amountInput("UAH")).toHaveValue(9000);
    expect(amountInput("USD")).toHaveValue(80);
  });

  it("shows the amounts current at the moment it opens again", () => {
    const raised: BookBudgetOverview = {
      budgets: [
        {
          currency: "UAH",
          currentMonth: { ...PROGRESS, budget: 12500, remaining: 12500, remainingSigned: 12500 },
          spendCoverage: EMPTY_COVERAGE,
          upcomingChanges: [],
        },
      ],
      month: "2026-08-01",
    };
    const { rerender } = renderWithProviders(budgetDialog({ open: true, overview: OVERVIEW }));
    expect(amountInput("UAH")).toHaveValue(9000);

    rerender(budgetDialog({ open: false, overview: OVERVIEW }));
    rerender(budgetDialog({ open: false, overview: raised }));
    rerender(budgetDialog({ open: true, overview: raised }));

    expect(amountInput("UAH")).toHaveValue(12500);
  });
});

describe("StatisticsBudgetDialog loading and refetching", () => {
  it("offers a retry inside the dialog when the budgets did not load", async () => {
    const retry = vi.fn();
    renderWithProviders(
      <StatisticsBudgetDialog
        onOpenChange={vi.fn()}
        open
        scope={scopeOf(undefined, { isInitialError: true, isLoading: false, retry })}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(copy.loadFailed);
    await userEvent.click(screen.getByRole("button", { name: messages.common.retry }));

    expect(retry).toHaveBeenCalledOnce();
  });

  it("keeps the typed amount when a refetch fails", async () => {
    const { rerender } = renderDialog();
    await typeAmount("UAH", "12000");

    rerender(
      <StatisticsBudgetDialog
        onOpenChange={vi.fn()}
        open
        scope={scopeOf(OVERVIEW, { isRefetchError: true })}
      />,
    );

    expect(screen.getByText(messages.common.form.errors.refetch)).toBeInTheDocument();
    expect(amountInput("UAH")).toHaveValue(12000);
    expect(saveButton()).toBeEnabled();
  });

  it("keeps the opened amounts when fresh ones arrive", () => {
    const { rerender } = renderDialog();

    rerender(budgetDialog({ open: true, overview: withUahBudget(12500) }));

    expect(amountInput("UAH")).toHaveValue(9000);
  });
});

describe("StatisticsBudgetDialog saving", () => {
  it("locks save again once the opened amount is typed back", async () => {
    renderDialog();
    await typeAmount("UAH", "12000");
    expect(saveButton()).toBeEnabled();

    await typeAmount("UAH", "9000");

    expect(saveButton()).toBeDisabled();
  });

  it("marks an amount of zero at its own currency and sends nothing", async () => {
    renderDialog();
    await typeAmount("UAH", "0");

    await save();

    expect(amountInput("UAH")).toHaveAccessibleDescription(
      copy.dialog.invalidAmount.replace("{currency}", "UAH"),
    );
    await waitFor(() => expect(amountInput("UAH")).toHaveFocus());
    expect(amountInput("USD")).toHaveAttribute("aria-invalid", "false");
    expect(postCall("/api/delivery/budgets")).toBeUndefined();
  });

  it("keeps the amount next to the reason when the server rejects it", async () => {
    respondToSave = () => jsonResponse({ message: "rejected" }, 400);
    renderDialog();
    await typeAmount("UAH", "12000");

    await save();

    expect(await screen.findByRole("alert")).toHaveTextContent(copy.dialog.failed);
    expect(amountInput("UAH")).toHaveValue(12000);
  });

  it("confirms a save whose answer was lost by reading the budgets back", async () => {
    respondToSave = () => jsonResponse({ message: "boom" }, 500);
    respondToOverview = () => jsonResponse(withUahBudget(12000));
    renderDialog();
    await typeAmount("UAH", "12000");

    await save();

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(copy.dialog.saved));
  });

  it("does not claim a result while the budgets still read the old amount", async () => {
    respondToSave = () => jsonResponse({ message: "boom" }, 500);
    renderDialog();
    await typeAmount("UAH", "12000");

    await save();

    expect(await screen.findByText(messages.common.outcome.unresolved)).toBeInTheDocument();
    expect(amountInput("UAH")).toHaveValue(12000);
    expect(toast.success).not.toHaveBeenCalled();
  });
});

describe("StatisticsBudgetDialog profile time zone arriving after it opens", () => {
  it("opens on the profile's current month once the profile time zone arrives", async () => {
    vi.setSystemTime(TOKYO_PROFILE.now);
    const releaseSettings = holdProfileSettings();
    renderDialog();
    expect(monthField()).toHaveTextContent("серпень 2026");

    releaseSettings(TOKYO_PROFILE.settings);

    await waitFor(() => expect(monthField()).toHaveTextContent("вересень 2026"));
    await typeAmount("UAH", "12000");
    await save();
    await waitFor(() => expect(postPayload("/api/delivery/budgets")).toBeDefined());
    expect(postPayload("/api/delivery/budgets")).toMatchObject({
      effectiveFromMonth: "2026-09-01",
    });
  });

  it("keeps the month the reader picked when the profile time zone arrives", async () => {
    vi.setSystemTime(TOKYO_PROFILE.now);
    const releaseSettings = holdProfileSettings();
    renderDialog();
    await pickMonth("жовтень");

    releaseSettings(TOKYO_PROFILE.settings);
    await userEvent.click(monthField());
    await waitFor(() => expect(screen.getByRole("button", { name: "серпень" })).toBeDisabled());

    expect(monthField()).toHaveTextContent("жовтень 2026");
  });

  it("shows the budget covering the profile month for currencies the reader has not typed", async () => {
    vi.setSystemTime(TOKYO_PROFILE.now);
    const releaseSettings = holdProfileSettings();
    renderDialog({
      budgets: [
        {
          currency: "UAH",
          currentMonth: { ...PROGRESS, validToMonth: "2026-09-01" },
          spendCoverage: EMPTY_COVERAGE,
          upcomingChanges: [
            { effectiveFromMonth: "2026-09-01", kind: "change", monthlyAmount: 12000 },
          ],
        },
      ],
      month: "2026-08-01",
    });
    expect(amountInput("UAH")).toHaveValue(9000);

    releaseSettings(TOKYO_PROFILE.settings);

    await waitFor(() => expect(amountInput("UAH")).toHaveValue(12000));
  });
});
