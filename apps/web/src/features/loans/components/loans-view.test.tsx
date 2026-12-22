import "@testing-library/jest-dom/vitest";

import type {
  BookView,
  LoanContactView,
  LoanDirectionSummary,
  LoanHistoryOverviewView,
  LoanListItemView,
  LoansQuickCounts,
  LoansSummaryView,
  LoanType,
} from "@app/shared";
import type { OnUrlUpdateFunction, UrlUpdateEvent } from "nuqs/adapters/testing";
import type { ReactNode } from "react";

import { defaultUserProfileSettings } from "@app/shared";
import { addDays, format } from "date-fns";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { act } from "react";
import { toast } from "sonner";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { makeBookView } from "@/features/books/components/book-details.fixtures";
import messages from "@/messages/uk.json";
import {
  mockIntersectionObserver,
  renderWithProviders,
  screen,
  userEvent,
  waitFor,
  within,
} from "@/test-utils";

import { loanKeys, matchesLoans } from "../api/loan-keys";
import { LOANS_PAGE_SIZE } from "../model/loans-query";
import { LoansView } from "./loans-view";

const push = vi.fn();

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { dismiss: vi.fn(), error: vi.fn(), success: vi.fn() }),
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push, replace: vi.fn() }),
}));

const CONTACT_IDS = {
  iryna: "33333333-3333-4333-8333-333333333333",
  olena: "11111111-1111-4111-8111-111111111111",
  olya: "44444444-4444-4444-8444-444444444444",
  petro: "22222222-2222-4222-8222-222222222222",
} as const;

const copy = messages.loans;
const actions = messages.loans.actions;
const contactDrawer = messages.loans.contactDrawer;
const stats = messages.loans.stats;
const attention = messages.loans.sidebar.attention;
const longHeld = messages.loans.sidebar.longHeld;
const people = messages.loans.sidebar.people;
const quickFilters = messages.loans.quickFilters;
const advanced = messages.loans.advancedFilters;
const activeFilters = messages.loans.activeFilters;
const filters = messages.common.filters;
const collection = messages.common.collection;
const contentState = messages.common.contentState;
const row = messages.loans.row;
const sort = messages.loans.sort;
const upcoming = messages.loans.sidebar.upcoming;
const requestedUrls: string[] = [];
const PINNED_CLOCK = {
  afterMidday: "2026-11-15T12:05:00.000Z",
  kyivPastMidnight: "2026-11-15T22:30:00.000Z",
  midday: "2026-11-15T12:00:00.000Z",
  timeZone: "UTC",
} as const;
const LENDABLE_BOOK = makeBookView({ ownershipStatus: "owned", title: "Кобзар" });

let contactPending = false;
let listStatus = 200;
let summaryStatus = 200;
let profileTimeZone: string = PINNED_CLOCK.timeZone;
let libraryTotal = 3;
let lendCandidates: BookView[] = [LENDABLE_BOOK];

const EMPTY_DIRECTION_SUMMARY: LoanDirectionSummary = {
  earliestLoanDate: null,
  longHeldCount: 0,
  longHeldLoans: [],
  nearestReturnDate: null,
  noReminderWithDateCount: 0,
  noReturnDateCount: 0,
  noReturnDatePeopleCount: 0,
  oldestOverdueReturnDate: null,
  overdueCount: 0,
  peopleCount: 0,
  returningSoonCount: 0,
  topPeople: [],
  totalCount: 0,
  upcomingReturns: [],
};

const viewport = mockIntersectionObserver();

beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
});

afterAll(() => {
  vi.useRealTimers();
});

beforeEach(() => {
  vi.setSystemTime(PINNED_CLOCK.midday);
});

afterEach(() => {
  vi.unstubAllGlobals();
  requestedUrls.length = 0;
  contactPending = false;
  listStatus = 200;
  summaryStatus = 200;
  profileTimeZone = PINNED_CLOCK.timeZone;
  libraryTotal = 3;
  lendCandidates = [LENDABLE_BOOK];
  push.mockClear();
});

describe("LoansView", () => {
  it("asks the API only for borrowed loans and renders the borrowed page", async () => {
    mockLoans([loanItem("borrowed_from_someone", "Гобіт")]);

    renderLoans("borrowed_from_someone");

    expect(
      await screen.findByRole("heading", { level: 1, name: copy.pages.borrowed.title }),
    ).toBeInTheDocument();
    expect(await screen.findByText("Гобіт")).toBeInTheDocument();
    expect(listUrl()).toContain("type=borrowed_from_someone");
    expect(listUrl()).not.toContain("lent_to_someone");
  });

  it("asks the API only for lent loans and renders the lent page", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна")]);

    renderLoans("lent_to_someone");

    expect(
      await screen.findByRole("heading", { level: 1, name: copy.pages.lent.title }),
    ).toBeInTheDocument();
    expect(await screen.findByText("Дюна")).toBeInTheDocument();
    expect(listUrl()).toContain("type=lent_to_someone");
  });

  it("keeps the loaded loans and shows the refresh banner when a refetch fails", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна")]);
    const { queryClient } = renderLoans("lent_to_someone");
    expect(await screen.findByText("Дюна")).toBeInTheDocument();

    listStatus = 500;
    await act(() => queryClient.invalidateQueries({ predicate: matchesLoans }));

    expect(await screen.findByText(messages.common.refetchError)).toBeInTheDocument();
    expect(screen.getByText("Дюна")).toBeInTheDocument();
    expect(screen.queryByText(copy.states.error.title)).not.toBeInTheDocument();
  });

  it("says once that a loan was saved when only the list refresh failed", async () => {
    vi.mocked(toast.success).mockReturnValueOnce("saved-loan");
    mockLoans([loanItem("lent_to_someone", "Дюна", { expectedReturnDate: isoDaysFromToday(5) })]);
    renderLoans("lent_to_someone");
    await openLoanMenu("Дюна");
    vi.setSystemTime(PINNED_CLOCK.afterMidday);

    listStatus = 500;
    await userEvent.click(await screen.findByRole("menuitem", { name: "Продовжити на 7 днів" }));

    expect(await screen.findByText(messages.common.savedNotRefreshed)).toBeInTheDocument();
    expect(screen.queryByText(messages.common.refetchError)).not.toBeInTheDocument();
    await waitFor(() => expect(toast.dismiss).toHaveBeenCalledExactlyOnceWith("saved-loan"));
  });

  it("fails only the summary region when the summary cannot load and keeps the loans usable", async () => {
    summaryStatus = 500;
    mockLoans([loanItem("borrowed_from_someone", "Гобіт")]);

    renderLoans("borrowed_from_someone");

    expect(await screen.findByText("Гобіт")).toBeInTheDocument();
    expect(await screen.findByText(messages.common.summaryError.title)).toBeInTheDocument();
    expect(
      screen.queryByRole("complementary", { name: copy.sidebar.label }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(longHeld.empty)).not.toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: copy.toolbar.searchLabel.borrowed }),
    ).toBeInTheDocument();
    expect(screen.queryByText(copy.states.error.title)).not.toBeInTheDocument();
  });

  it("keeps the last summary values with one refresh notice when a summary refetch fails", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна")], {
      lent: { ...EMPTY_DIRECTION_SUMMARY, totalCount: 8 },
    });
    const { queryClient } = renderLoans("lent_to_someone");
    expect(within(await findStatCard(stats.lent.total.label)).getByText("8")).toBeInTheDocument();

    summaryStatus = 500;
    await act(() => queryClient.invalidateQueries({ queryKey: loanKeys.summary }));

    expect(await screen.findByText(messages.common.refetchError)).toBeInTheDocument();
    expect(screen.getAllByText(messages.common.refetchError)).toHaveLength(1);
    expect(within(await findStatCard(stats.lent.total.label)).getByText("8")).toBeInTheDocument();
    expect(screen.queryByText(messages.common.summaryError.title)).not.toBeInTheDocument();
    expect(screen.getByText("Дюна")).toBeInTheDocument();
  });

  it("opens the person card from the name in a row", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна")]);

    renderLoans("lent_to_someone");

    const card = await findLoanCard("Дюна");
    await userEvent.click(within(card).getByRole("button", { name: openContactLabel("Оля") }));

    const drawer = await screen.findByRole("dialog");
    expect(await within(drawer).findByRole("heading", { name: "Оля" })).toBeInTheDocument();
    expect(requestedUrls).toContain(`/api/loans/contacts/${CONTACT_IDS.olya}`);
  });

  it("renders no tab switcher", async () => {
    mockLoans([loanItem("borrowed_from_someone", "Гобіт")]);

    renderLoans("borrowed_from_someone");

    await screen.findByText("Гобіт");
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
  });

  it("keeps search and filters from the URL in the request", async () => {
    mockLoans([loanItem("borrowed_from_someone", "Гобіт")]);

    renderLoans("borrowed_from_someone", "?q=hobbit&filter=overdue&sort=title");

    await screen.findByText("Гобіт");
    expect(listUrl()).toContain("search=hobbit");
    expect(listUrl()).toContain("filter=overdue");
    expect(listUrl()).toContain("sort=title");
  });

  it("keeps the quick filters to loan status on both pages", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна")], {
      lent: { ...EMPTY_DIRECTION_SUMMARY, noReminderWithDateCount: 5, totalCount: 6 },
    });

    renderLoans("lent_to_someone");

    await findChip(quickFilters.all);
    expect(screen.getAllByRole("radio")).toHaveLength(4);
    expect(screen.queryByRole("radio", { name: /нагадування/i })).not.toBeInTheDocument();
  });

  it("filters the list from a chip and starts it over at the first page", async () => {
    const { events, onUrlUpdate } = trackUrl();
    mockLoans(
      Array.from({ length: 12 }, (_, index) =>
        loanItem("borrowed_from_someone", `Книга ${index + 1}`),
      ),
      { borrowed: { ...EMPTY_DIRECTION_SUMMARY, overdueCount: 4, totalCount: 12 } },
    );

    renderLoans("borrowed_from_someone", "", onUrlUpdate);

    expect(await screen.findByText("Книга 1")).toBeInTheDocument();
    viewport.enterViewport();
    expect(await screen.findByText("Книга 11")).toBeInTheDocument();
    expect(listUrls().some((url) => url.includes("pageNumber=2"))).toBe(true);

    requestedUrls.length = 0;
    await userEvent.click(await findChip(quickFilters.overdue));

    await waitFor(() => {
      expect(events.at(-1)?.searchParams.get("filter")).toBe("overdue");
    });
    await waitFor(() => {
      expect(listUrls().some((url) => url.includes("filter=overdue"))).toBe(true);
    });
    expect(listUrls().at(0)).toContain("pageNumber=1");
  });

  it("counts the loaded loans against every loan that matches, not the summary total", async () => {
    mockLoans(
      Array.from({ length: 12 }, (_, index) =>
        loanItem("borrowed_from_someone", `Книга ${index + 1}`),
      ),
      { borrowed: { ...EMPTY_DIRECTION_SUMMARY, totalCount: 17 } },
    );

    renderLoans("borrowed_from_someone");

    expect(await screen.findByText("Показано 10 з 12 книг")).toBeInTheDocument();
  });

  it("leads the borrowed card with the term and the owner", async () => {
    mockLoans([
      loanItem("borrowed_from_someone", "Гобіт", {
        expectedReturnDate: isoDaysFromToday(5),
        personName: "Ігор",
      }),
    ]);

    renderLoans("borrowed_from_someone");

    const card = await findLoanCard("Гобіт");
    expect(within(card).getByText("Повернути через 5 днів")).toBeInTheDocument();
    expect(within(card).getByText("Ігор")).toBeInTheDocument();
    expect(within(card).getByText(row.personBorrowed)).toBeInTheDocument();
  });

  it("spells the return term once, with the exact date underneath", async () => {
    const due = dueIn(-3);
    mockLoans([
      loanItem("lent_to_someone", "Дюна", {
        expectedReturnDate: due.iso,
        loanUiStatus: "overdue",
      }),
    ]);

    renderLoans("lent_to_someone");

    const card = await findLoanCard("Дюна");
    expect(within(card).getByText("Прострочено на 3 дні")).toBeInTheDocument();
    expect(
      within(card).getByText(row.term.wasDue.replace("{date}", due.display)),
    ).toBeInTheDocument();
    expect(within(card).queryByText(messages.loans.status.overdue)).not.toBeInTheDocument();
    expect(within(card).queryByText(due.display)).not.toBeInTheDocument();
  });

  it.each([
    { expected: row.term.today, offset: 0, status: "return_soon" as const },
    { expected: row.term.tomorrow, offset: 1, status: "return_soon" as const },
    { expected: "Повернути через 2 дні", offset: 2, status: "return_soon" as const },
    { expected: "Повернути через 9 днів", offset: 9, status: "on_time" as const },
  ])("reads a $offset-day term as its own sentence", async ({ expected, offset, status }) => {
    const due = dueIn(offset);
    mockLoans([
      loanItem("borrowed_from_someone", "Гобіт", {
        expectedReturnDate: due.iso,
        loanUiStatus: status,
      }),
    ]);

    renderLoans("borrowed_from_someone");

    const card = await findLoanCard("Гобіт");
    expect(within(card).getByText(expected)).toBeInTheDocument();
    expect(
      within(card).getByText(row.term.dueBy.replace("{date}", due.display)),
    ).toBeInTheDocument();
    expect(within(card).queryByText(messages.loans.status[status])).not.toBeInTheDocument();
  });

  it("leaves a loan without a due date with a single line", async () => {
    mockLoans([
      loanItem("lent_to_someone", "Дюна", {
        expectedReturnDate: null,
        loanUiStatus: "no_return_date",
      }),
    ]);

    renderLoans("lent_to_someone");

    const card = await findLoanCard("Дюна");
    expect(within(card).getByText(row.term.none)).toBeInTheDocument();
    expect(within(card).queryByText(messages.loans.status.no_return_date)).not.toBeInTheDocument();
    expect(within(card).queryByText(/^До /)).not.toBeInTheDocument();
    expect(within(card).queryByText(/^Термін був /)).not.toBeInTheDocument();
  });

  it("counts how long a lent book is overdue and closes the loan from the menu", async () => {
    mockLoans([
      loanItem("lent_to_someone", "Дюна", {
        expectedReturnDate: isoDaysFromToday(-8),
        loanUiStatus: "overdue",
        personName: "Олена",
      }),
    ]);

    renderLoans("lent_to_someone");

    const card = await findLoanCard("Дюна");
    expect(within(card).getByText("Прострочено на 8 днів")).toBeInTheDocument();
    expect(within(card).getByText(row.personLent)).toBeInTheDocument();

    const menuTriggers = within(card).getAllByRole("button", {
      name: messages.loans.actions.menu,
    });
    await userEvent.click(menuTriggers[0] ?? card);
    await userEvent.click(
      await screen.findByRole("menuitem", { name: messages.loans.actions.markReturned }),
    );

    expect(
      await screen.findByRole("alertdialog", { name: messages.loans.return.titleLent }),
    ).toBeInTheDocument();
  });

  it("offers the quick actions of a dated loan", async () => {
    mockLoans([
      loanItem("lent_to_someone", "Дюна", {
        expectedReturnDate: isoDaysFromToday(5),
        remindBeforeDays: 3,
        remindToReturn: true,
      }),
    ]);

    renderLoans("lent_to_someone");

    await openLoanMenu("Дюна");

    expect(await screen.findByRole("menuitem", { name: actions.edit })).toBeVisible();
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      actions.edit,
      "Продовжити на 7 днів",
      "Продовжити на 14 днів",
      "Нагадування: за 3 дні",
      actions.markReturned,
    ]);
  });

  it("asks the API to push the return date and names the new one", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна", { expectedReturnDate: isoDaysFromToday(5) })]);

    renderLoans("lent_to_someone");

    await openLoanMenu("Дюна");
    await userEvent.click(await screen.findByRole("menuitem", { name: "Продовжити на 7 днів" }));

    await waitFor(() => {
      expect(requestedUrls.some((url) => url.includes("/loan/extend"))).toBe(true);
    });
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith(
        expect.stringContaining("Новий термін повернення —"),
      );
    });
  });

  it("keeps extending away from a loan without a return date and offers no date item", async () => {
    mockLoans([
      loanItem("lent_to_someone", "Дюна", {
        expectedReturnDate: null,
        loanUiStatus: "no_return_date",
      }),
    ]);

    renderLoans("lent_to_someone");

    await openLoanMenu("Дюна");

    expect(await screen.findByRole("menuitem", { name: actions.edit })).toBeVisible();
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      actions.edit,
      `${actions.reminderSetup}${actions.reminderNeedsDate}`,
      actions.markReturned,
    ]);
    expect(screen.queryByRole("menuitem", { name: /Продовжити/ })).not.toBeInTheDocument();
  });

  it("disables the reminder of a loan without a return date and says why", async () => {
    mockLoans([
      loanItem("lent_to_someone", "Дюна", {
        expectedReturnDate: null,
        loanUiStatus: "no_return_date",
      }),
    ]);

    renderLoans("lent_to_someone");

    await openLoanMenu("Дюна");

    const reminder = await screen.findByRole("menuitem", {
      name: new RegExp(`^${actions.reminderSetup}`),
    });
    expect(reminder).toHaveAttribute("aria-disabled", "true");
    expect(reminder).toHaveTextContent(actions.reminderNeedsDate);
  });

  it("counts an overdue loan from today instead of offering to extend it", async () => {
    mockLoans([
      loanItem("lent_to_someone", "Дюна", {
        expectedReturnDate: isoDaysFromToday(-4),
        loanUiStatus: "overdue",
      }),
    ]);

    renderLoans("lent_to_someone");

    await openLoanMenu("Дюна");

    expect(
      await screen.findByRole("menuitem", { name: "Новий термін через 7 днів" }),
    ).toBeVisible();
    expect(screen.getByRole("menuitem", { name: "Новий термін через 14 днів" })).toBeVisible();
    expect(screen.queryByRole("menuitem", { name: /Продовжити/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: actions.reminderSetup })).not.toBeInTheDocument();
  });

  it("says a loan has no return date instead of leaving the term blank", async () => {
    mockLoans([
      loanItem("lent_to_someone", "Дюна", {
        expectedReturnDate: null,
        loanUiStatus: "no_return_date",
      }),
    ]);

    renderLoans("lent_to_someone");

    const card = await findLoanCard("Дюна");
    expect(within(card).getByText(row.term.none)).toBeInTheDocument();
  });

  it("asks for the urgency order by default", async () => {
    mockLoans([loanItem("borrowed_from_someone", "Гобіт")]);

    renderLoans("borrowed_from_someone");

    await screen.findByText("Гобіт");
    expect(listUrl()).toContain("sort=overdue_first");
  });

  it("falls back to the urgency order when the URL still asks for the retired sort", async () => {
    mockLoans([loanItem("borrowed_from_someone", "Гобіт")]);

    renderLoans("borrowed_from_someone", "?sort=return_soonest");

    await screen.findByText("Гобіт");
    expect(listUrl()).toContain("sort=overdue_first");
    expect(listUrl()).not.toContain("return_soonest");
  });

  it("names the sorts after the page the reader is on", async () => {
    mockLoans([loanItem("borrowed_from_someone", "Гобіт")]);

    renderLoans("borrowed_from_someone", "?sort=person");

    await screen.findByText("Гобіт");
    await userEvent.click(screen.getByText(sort.mobile.trigger.borrowed.person));

    const sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByText(sort.borrowed.overdue_first)).toBeInTheDocument();
    expect(within(sheet).getByText(sort.borrowed.loan_date)).toBeInTheDocument();
    expect(within(sheet).getByText(sort.borrowed.person)).toBeInTheDocument();
    expect(within(sheet).queryByText(sort.lent.loan_date)).not.toBeInTheDocument();
    expect(within(sheet).queryByText(sort.lent.person)).not.toBeInTheDocument();
  });

  it("names the same sorts after the lent page", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна")]);

    renderLoans("lent_to_someone", "?sort=person");

    await screen.findByText("Дюна");
    await userEvent.click(screen.getByText(sort.mobile.trigger.lent.person));

    const sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByText(sort.lent.overdue_first)).toBeInTheDocument();
    expect(within(sheet).getByText(sort.lent.loan_date)).toBeInTheDocument();
    expect(within(sheet).getByText(sort.lent.person)).toBeInTheDocument();
    expect(within(sheet).queryByText(sort.borrowed.loan_date)).not.toBeInTheDocument();
    expect(within(sheet).queryByText(sort.borrowed.person)).not.toBeInTheDocument();
  });

  it("puts the sort ahead of the filters in the toolbar", async () => {
    mockLoans([loanItem("borrowed_from_someone", "Гобіт")]);

    renderLoans("borrowed_from_someone");

    const filtersTrigger = await screen.findByRole("button", { name: new RegExp(filters.trigger) });
    const sortControls = [
      screen.getByRole("button", { name: new RegExp(`^${collection.sort.label}: `) }),
      screen.getByRole("combobox", { name: collection.sort.label }),
    ];
    for (const sortControl of sortControls) {
      expect(sortControl.compareDocumentPosition(filtersTrigger)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
    }
  });

  it("shows the next loans in place instead of paging through them", async () => {
    mockLoans(
      Array.from({ length: 12 }, (_, index) =>
        loanItem("borrowed_from_someone", `Книга ${index + 1}`),
      ),
    );

    renderLoans("borrowed_from_someone");

    expect(await screen.findByText("Книга 1")).toBeInTheDocument();
    expect(screen.queryByText("Книга 11")).not.toBeInTheDocument();

    viewport.enterViewport();

    expect(await screen.findByText("Книга 11")).toBeInTheDocument();
    expect(screen.getByText("Книга 1")).toBeInTheDocument();

    viewport.enterViewport();
    expect(listUrls().some((url) => url.includes("pageNumber=3"))).toBe(false);
  });

  it("asks for no further page when every loan already fits", async () => {
    mockLoans([loanItem("borrowed_from_someone", "Гобіт")]);

    renderLoans("borrowed_from_someone");

    await screen.findByText("Гобіт");
    viewport.enterViewport();
    expect(listUrls().some((url) => url.includes("pageNumber=2"))).toBe(false);
  });

  it("builds the borrowed stat cards from the summary", async () => {
    mockLoans([loanItem("borrowed_from_someone", "Гобіт")], {
      borrowed: {
        ...EMPTY_DIRECTION_SUMMARY,
        earliestLoanDate: isoDaysFromToday(-47),
        longHeldCount: 2,
        nearestReturnDate: isoDaysFromToday(2),
        oldestOverdueReturnDate: isoDaysFromToday(-11),
        overdueCount: 3,
        peopleCount: 5,
        returningSoonCount: 4,
        totalCount: 8,
      },
    });

    renderLoans("borrowed_from_someone");

    const total = await findStatCard(stats.borrowed.total.label);
    expect(within(total).getByText("8")).toBeInTheDocument();
    expect(within(total).getByText("книг")).toBeInTheDocument();
    expect(within(total).getByText("Від 5 різних людей")).toBeInTheDocument();

    const returningSoon = await findStatCard(stats.returningSoon.label);
    expect(within(returningSoon).getByText("4")).toBeInTheDocument();
    expect(within(returningSoon).getByText("Найближче — через 2 дні")).toBeInTheDocument();

    const overdue = await findStatCard(stats.overdue.label);
    expect(within(overdue).getByText("3")).toBeInTheDocument();
    expect(within(overdue).getByText("Найдовше — на 11 днів")).toBeInTheDocument();

    const longHeld = await findStatCard(stats.borrowed.longHeld.label);
    expect(within(longHeld).getByText("2")).toBeInTheDocument();
    expect(within(longHeld).getByText("Найдовше — 47 днів")).toBeInTheDocument();
  });

  it("builds the lent stat cards from the summary", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна")], {
      lent: {
        ...EMPTY_DIRECTION_SUMMARY,
        nearestReturnDate: isoDaysFromToday(2),
        noReturnDateCount: 4,
        noReturnDatePeopleCount: 3,
        oldestOverdueReturnDate: isoDaysFromToday(-11),
        overdueCount: 3,
        peopleCount: 5,
        returningSoonCount: 4,
        totalCount: 8,
      },
    });

    renderLoans("lent_to_someone");

    const total = await findStatCard(stats.lent.total.label);
    expect(within(total).getByText("8")).toBeInTheDocument();
    expect(within(total).getByText("книг")).toBeInTheDocument();
    expect(within(total).getByText("У 5 різних людей")).toBeInTheDocument();

    const returningSoon = await findStatCard(stats.returningSoon.label);
    expect(within(returningSoon).getByText("4")).toBeInTheDocument();
    expect(within(returningSoon).getByText("Найближче — через 2 дні")).toBeInTheDocument();

    const overdue = await findStatCard(stats.overdue.label);
    expect(within(overdue).getByText("3")).toBeInTheDocument();
    expect(within(overdue).getByText("Найдовше — на 11 днів")).toBeInTheDocument();

    const noReturnDate = await findStatCard(stats.lent.noReturnDate.label);
    expect(within(noReturnDate).getByText("4")).toBeInTheDocument();
    expect(within(noReturnDate).getByText("У 3 різних людей")).toBeInTheDocument();
  });

  it("keeps the borrowed-only cards off the lent page", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна")], {
      lent: { ...EMPTY_DIRECTION_SUMMARY, totalCount: 1 },
    });

    renderLoans("lent_to_someone");

    await findStatCard(stats.lent.total.label);
    expect(screen.queryByText(stats.borrowed.total.label)).not.toBeInTheDocument();
    expect(screen.queryByText(stats.borrowed.longHeld.label)).not.toBeInTheDocument();
  });

  it("names today and tomorrow instead of counting days to the nearest return", async () => {
    mockLoans([loanItem("borrowed_from_someone", "Гобіт")], {
      borrowed: {
        ...EMPTY_DIRECTION_SUMMARY,
        nearestReturnDate: isoDaysFromToday(1),
        returningSoonCount: 1,
        totalCount: 1,
      },
    });

    renderLoans("borrowed_from_someone");

    const card = await findStatCard(stats.returningSoon.label);
    expect(within(card).getByText(stats.returningSoon.tomorrow)).toBeInTheDocument();
  });

  it("falls back to the calm wording when a borrowed stat is empty", async () => {
    mockLoans([loanItem("borrowed_from_someone", "Гобіт")], {
      borrowed: { ...EMPTY_DIRECTION_SUMMARY, totalCount: 1 },
    });

    renderLoans("borrowed_from_someone");

    const returningSoon = await findStatCard(stats.returningSoon.label);
    expect(
      within(returningSoon).getByText("Немає повернень у найближчі 7 днів"),
    ).toBeInTheDocument();

    const overdue = await findStatCard(stats.overdue.label);
    expect(within(overdue).getByText(stats.overdue.empty)).toBeInTheDocument();

    const longHeld = await findStatCard(stats.borrowed.longHeld.label);
    expect(
      within(longHeld).getByText("Немає книг, позичених 30 днів і більше"),
    ).toBeInTheDocument();
  });

  it("falls back to the calm wording when every lent loan has a return date", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна")], {
      lent: { ...EMPTY_DIRECTION_SUMMARY, totalCount: 1 },
    });

    renderLoans("lent_to_someone");

    const noReturnDate = await findStatCard(stats.lent.noReturnDate.label);
    expect(within(noReturnDate).getByText(stats.lent.noReturnDate.empty)).toBeInTheDocument();
  });

  it("hides the stat cards and explains the page when nothing is borrowed", async () => {
    mockLoans([], { lent: { ...EMPTY_DIRECTION_SUMMARY, totalCount: 2 } });

    renderLoans("borrowed_from_someone");

    expect(await screen.findByText(copy.states.typeEmpty.borrowed.title)).toBeInTheDocument();
    expect(screen.getByText(copy.states.typeEmpty.borrowed.description)).toBeInTheDocument();
    expect(screen.queryByText(stats.borrowed.total.label)).not.toBeInTheDocument();
    expect(screen.queryByText(stats.overdue.label)).not.toBeInTheDocument();
  });

  it("hides the stat cards and explains the page when nothing is lent out", async () => {
    mockLoans([], { borrowed: { ...EMPTY_DIRECTION_SUMMARY, totalCount: 2 } });

    renderLoans("lent_to_someone");

    expect(await screen.findByText(copy.states.typeEmpty.lent.title)).toBeInTheDocument();
    expect(screen.getByText(copy.states.typeEmpty.lent.description)).toBeInTheDocument();
    expect(screen.queryByText(stats.lent.total.label)).not.toBeInTheDocument();
    expect(screen.queryByText(stats.overdue.label)).not.toBeInTheDocument();
  });

  it("lists what needs attention in the borrowed sidebar", async () => {
    mockLoans([loanItem("borrowed_from_someone", "Гобіт")], {
      borrowed: {
        ...EMPTY_DIRECTION_SUMMARY,
        noReturnDateCount: 3,
        oldestOverdueReturnDate: isoDaysFromToday(-11),
        overdueCount: 2,
        totalCount: 8,
      },
    });

    renderLoans("borrowed_from_someone");

    expect(await screen.findByText(attention.title)).toBeInTheDocument();

    const overdueRow = await screen.findByRole("button", { name: /2 книги прострочено/ });
    expect(within(overdueRow).getByText("Найдовше — на 11 днів")).toBeInTheDocument();

    const noReturnDateRow = screen.getByRole("button", { name: /3 книги без дати повернення/ });
    expect(
      within(noReturnDateRow).getByText(attention.borrowed.no_return_date.detail),
    ).toBeInTheDocument();
  });

  it("applies the existing loans filter when an attention row is clicked", async () => {
    mockLoans([loanItem("borrowed_from_someone", "Гобіт")], {
      borrowed: {
        ...EMPTY_DIRECTION_SUMMARY,
        oldestOverdueReturnDate: isoDaysFromToday(-3),
        overdueCount: 1,
        totalCount: 4,
      },
    });

    renderLoans("borrowed_from_someone");

    await userEvent.click(await screen.findByRole("button", { name: /1 книга прострочена/ }));

    await waitFor(() => {
      expect(requestedUrls.some((url) => url.includes("filter=overdue"))).toBe(true);
    });
  });

  it("lights up the matching chip when an attention row applies its filter", async () => {
    mockLoans([loanItem("borrowed_from_someone", "Гобіт")], {
      borrowed: {
        ...EMPTY_DIRECTION_SUMMARY,
        noReturnDateCount: 3,
        overdueCount: 2,
        totalCount: 8,
      },
    });

    renderLoans("borrowed_from_someone");

    await userEvent.click(
      await screen.findByRole("button", { name: /3 книги без дати повернення/ }),
    );

    await waitFor(() => {
      expect(chip(quickFilters.no_return_date)).toBeChecked();
    });
    expect(chip(quickFilters.all)).not.toBeChecked();
  });

  it("reassures the reader when no borrowed loan needs attention", async () => {
    mockLoans([loanItem("borrowed_from_someone", "Гобіт")], {
      borrowed: { ...EMPTY_DIRECTION_SUMMARY, totalCount: 2 },
    });

    renderLoans("borrowed_from_someone");

    expect(await screen.findByText(attention.allClear.title)).toBeInTheDocument();
    expect(screen.getByText(attention.borrowed.allClearText)).toBeInTheDocument();
  });

  it("lists what needs attention in the lent sidebar, most urgent first", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна")], {
      lent: {
        ...EMPTY_DIRECTION_SUMMARY,
        noReminderWithDateCount: 5,
        noReturnDateCount: 4,
        noReturnDatePeopleCount: 3,
        oldestOverdueReturnDate: isoDaysFromToday(-12),
        overdueCount: 3,
        totalCount: 12,
      },
    });

    renderLoans("lent_to_someone");

    const block = await findSidebarBlock(attention.title);
    const rows = within(block).getAllByRole("button");

    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent("3 книги не повернули вчасно");
    expect(rows[0]).toHaveTextContent("Найдовше — на 12 днів");
    expect(rows[1]).toHaveTextContent("4 книги без дати повернення");
    expect(rows[1]).toHaveTextContent("У 3 різних людей");
    expect(rows[2]).toHaveTextContent("5 книг без нагадування");
    expect(rows[2]).toHaveTextContent("Для 5 вказано дату повернення");
  });

  it("turns the attention row into the reminder filter", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна")], {
      lent: { ...EMPTY_DIRECTION_SUMMARY, noReminderWithDateCount: 2, totalCount: 6 },
    });

    renderLoans("lent_to_someone");

    await userEvent.click(await screen.findByRole("button", { name: /2 книги без нагадування/ }));

    await waitFor(() => {
      expect(requestedUrls.some((url) => url.includes("reminder=off"))).toBe(true);
    });
    expect(requestedUrls.some((url) => url.includes("filter=without_reminder"))).toBe(false);
  });

  it("keeps loans that are merely due soon out of the lent attention block", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна")], {
      lent: {
        ...EMPTY_DIRECTION_SUMMARY,
        nearestReturnDate: isoDaysFromToday(1),
        returningSoonCount: 4,
        totalCount: 4,
      },
    });

    renderLoans("lent_to_someone");

    const block = await findSidebarBlock(attention.title);
    expect(within(block).queryAllByRole("button")).toHaveLength(0);
    expect(within(block).getByText(attention.allClear.title)).toBeInTheDocument();
    expect(within(block).getByText(attention.lent.allClearText)).toBeInTheDocument();
  });

  it("builds the upcoming returns block from the summary, not from the visible page", async () => {
    mockLoans([loanItem("lent_to_someone", "Гобіт")], {
      lent: {
        ...EMPTY_DIRECTION_SUMMARY,
        totalCount: 9,
        upcomingReturns: [
          loanItem("lent_to_someone", "Дюна", {
            expectedReturnDate: isoDaysFromToday(0),
            personName: "Ігор",
          }),
          loanItem("lent_to_someone", "Соляріс", {
            expectedReturnDate: isoDaysFromToday(1),
            personName: "Марта",
          }),
          loanItem("lent_to_someone", "Кобзар", {
            expectedReturnDate: isoDaysFromToday(3),
            personName: "Тарас",
          }),
        ],
      },
    });

    renderLoans("lent_to_someone");

    const block = await findSidebarBlock(upcoming.title);
    expect(within(block).getByText("Дюна")).toBeInTheDocument();
    expect(within(block).getByText("Ігор")).toBeInTheDocument();
    expect(within(block).getByText(upcoming.today)).toBeInTheDocument();
    expect(within(block).getByText(upcoming.tomorrow)).toBeInTheDocument();
    expect(within(block).getByText("Через 3 дні")).toBeInTheDocument();
    expect(within(block).queryByText("Гобіт")).not.toBeInTheDocument();
  });

  it("says there is nothing scheduled when no return is upcoming", async () => {
    mockLoans([loanItem("lent_to_someone", "Гобіт")], {
      lent: { ...EMPTY_DIRECTION_SUMMARY, noReturnDateCount: 1, totalCount: 1 },
    });

    renderLoans("lent_to_someone");

    const block = await findSidebarBlock(upcoming.title);
    expect(within(block).getByText(upcoming.empty)).toBeInTheDocument();
  });

  it("lists the people holding the most books, with their book counts", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна")], {
      lent: {
        ...EMPTY_DIRECTION_SUMMARY,
        topPeople: [
          { bookCount: 4, contactId: CONTACT_IDS.olena, covers: [], personName: "Олена" },
          { bookCount: 2, contactId: CONTACT_IDS.petro, covers: [], personName: "Петро" },
          { bookCount: 1, contactId: CONTACT_IDS.iryna, covers: [], personName: "Ірина" },
        ],
        totalCount: 7,
      },
    });

    renderLoans("lent_to_someone");

    const block = await findSidebarBlock(people.title);
    const rows = within(block).getAllByRole("listitem");

    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent("Олена");
    expect(rows[0]).toHaveTextContent("4 книги");
    expect(rows[1]).toHaveTextContent("Петро");
    expect(rows[1]).toHaveTextContent("2 книги");
    expect(rows[2]).toHaveTextContent("Ірина");
    expect(rows[2]).toHaveTextContent("1 книга");
    expect(
      within(block).getByRole("button", { name: openContactLabel("Олена") }),
    ).toBeInTheDocument();
    expect(
      within(block).getByRole("button", { name: personFilterLabel("Олена") }),
    ).toBeInTheDocument();
  });

  it("opens the person card from the name in the people block", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна")], {
      lent: {
        ...EMPTY_DIRECTION_SUMMARY,
        topPeople: [{ bookCount: 3, contactId: CONTACT_IDS.olya, covers: [], personName: "Оля" }],
        totalCount: 3,
      },
    });

    renderLoans("lent_to_someone");

    const block = await findSidebarBlock(people.title);
    const filterToggle = within(block).getByRole("button", { name: personFilterLabel("Оля") });

    await userEvent.click(within(block).getByRole("button", { name: openContactLabel("Оля") }));

    const drawer = await screen.findByRole("dialog");
    expect(await within(drawer).findByRole("heading", { name: "Оля" })).toBeInTheDocument();
    expect(requestedUrls).toContain(`/api/loans/contacts/${CONTACT_IDS.olya}`);
    expect(filterToggle).toHaveAttribute("aria-pressed", "false");
  });

  it("filters the list by a person when the row is clicked, and clears it on a second click", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна")], {
      lent: {
        ...EMPTY_DIRECTION_SUMMARY,
        topPeople: [
          { bookCount: 3, contactId: CONTACT_IDS.olena, covers: [], personName: "Олена" },
        ],
        totalCount: 3,
      },
    });

    renderLoans("lent_to_someone");

    const block = await findSidebarBlock(people.title);
    const filterToggle = within(block).getByRole("button", { name: personFilterLabel("Олена") });

    await userEvent.click(filterToggle);
    await waitFor(() => {
      expect(requestedUrls.some((url) => url.includes(`contactId=${CONTACT_IDS.olena}`))).toBe(
        true,
      );
    });
    await waitFor(() => {
      expect(filterToggle).toHaveAttribute("aria-pressed", "true");
    });

    requestedUrls.length = 0;
    await userEvent.click(filterToggle);
    await waitFor(() => {
      expect(filterToggle).toHaveAttribute("aria-pressed", "false");
    });
    expect(requestedUrls.every((url) => !url.includes("contactId="))).toBe(true);
  });

  it("drops a legacy person filter from the URL instead of asking the API for it", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна")], {
      lent: {
        ...EMPTY_DIRECTION_SUMMARY,
        topPeople: [
          { bookCount: 3, contactId: CONTACT_IDS.olena, covers: [], personName: "Олена" },
        ],
        totalCount: 3,
      },
    });

    renderLoans("lent_to_someone", `?person=${encodeURIComponent("Олена")}&contactId=olena`);

    expect(await screen.findByText("Дюна")).toBeInTheDocument();
    expect(listUrl()).not.toContain("person=");
    expect(listUrl()).not.toContain("contactId=");

    const block = await findSidebarBlock(people.title);
    expect(within(block).getByRole("button", { name: personFilterLabel("Олена") })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("hides the people block when nobody is holding a book", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна")], {
      lent: { ...EMPTY_DIRECTION_SUMMARY, totalCount: 0 },
    });

    renderLoans("lent_to_someone");

    await findSidebarBlock(upcoming.title);
    expect(within(sidebar()).queryByText(people.title)).not.toBeInTheDocument();
  });

  it("lists the long-held loans of the borrowed page, oldest first", async () => {
    mockLoans([loanItem("borrowed_from_someone", "Гобіт")], {
      borrowed: {
        ...EMPTY_DIRECTION_SUMMARY,
        longHeldCount: 2,
        longHeldLoans: [
          loanItem("borrowed_from_someone", "Дюна", {
            loanDate: isoDaysFromToday(-47),
            personName: "Ігор",
          }),
          loanItem("borrowed_from_someone", "Соляріс", {
            loanDate: isoDaysFromToday(-31),
            personName: "Марта",
          }),
        ],
        totalCount: 9,
      },
    });

    renderLoans("borrowed_from_someone");

    const block = await findSidebarBlock(longHeld.title);
    expect(within(block).getByText("Дюна")).toBeInTheDocument();
    expect(within(block).getByText("Ігор")).toBeInTheDocument();
    expect(within(block).getByText("47 днів у вас")).toBeInTheDocument();
    expect(within(block).getByText("31 день у вас")).toBeInTheDocument();
    expect(within(block).queryByText("Гобіт")).not.toBeInTheDocument();
  });

  it("opens the book behind a long-held loan", async () => {
    mockLoans([loanItem("borrowed_from_someone", "Гобіт")], {
      borrowed: {
        ...EMPTY_DIRECTION_SUMMARY,
        longHeldCount: 1,
        longHeldLoans: [
          loanItem("borrowed_from_someone", "Дюна", { loanDate: isoDaysFromToday(-33) }),
        ],
        totalCount: 2,
      },
    });

    renderLoans("borrowed_from_someone");

    const block = await findSidebarBlock(longHeld.title);
    expect(within(block).getByRole("link", { name: /Дюна/ })).toHaveAttribute(
      "href",
      "/books/book-Дюна",
    );
  });

  it("says no book has been held long when none is", async () => {
    mockLoans([loanItem("borrowed_from_someone", "Гобіт")], {
      borrowed: { ...EMPTY_DIRECTION_SUMMARY, totalCount: 1 },
    });

    renderLoans("borrowed_from_someone");

    const block = await findSidebarBlock(longHeld.title);
    expect(within(block).getByText(longHeld.empty)).toBeInTheDocument();
  });

  it("keeps the lent-only sidebar blocks off the borrowed page", async () => {
    mockLoans([loanItem("borrowed_from_someone", "Гобіт")], {
      borrowed: { ...EMPTY_DIRECTION_SUMMARY, totalCount: 1 },
    });

    renderLoans("borrowed_from_someone");

    await findSidebarBlock(longHeld.title);
    expect(within(sidebar()).queryByText(upcoming.title)).not.toBeInTheDocument();
    expect(within(sidebar()).queryByText(people.title)).not.toBeInTheDocument();
  });

  it("sends the reader to the other page when this one has no loans", async () => {
    mockLoans([], { lent: { ...EMPTY_DIRECTION_SUMMARY, totalCount: 3 } });

    renderLoans("borrowed_from_someone");

    await userEvent.click(
      await screen.findByRole("button", { name: copy.states.typeEmpty.borrowed.openOther }),
    );

    expect(push).toHaveBeenCalledWith("/loans/lent");
  });

  it("sends the reader to the borrowed page when nothing is lent out", async () => {
    mockLoans([], { borrowed: { ...EMPTY_DIRECTION_SUMMARY, totalCount: 4 } });

    renderLoans("lent_to_someone");

    await userEvent.click(
      await screen.findByRole("button", { name: copy.states.typeEmpty.lent.openOther }),
    );

    expect(push).toHaveBeenCalledWith("/loans/borrowed");
  });

  it("hides the lent toolbar when nothing is lent out, however many books are borrowed", async () => {
    mockLoans([], { borrowed: { ...EMPTY_DIRECTION_SUMMARY, totalCount: 4 } });

    renderLoans("lent_to_someone");

    await screen.findByRole("button", { name: copy.states.typeEmpty.lent.openOther });
    expect(
      screen.queryByRole("textbox", { name: copy.toolbar.searchLabel.lent }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: new RegExp(filters.trigger) }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: collection.sort.label })).not.toBeInTheDocument();
  });
});

describe("LoansView quick filter counts", () => {
  it("shows the chip counts from quick-counts and keeps the stat cards on the summary", async () => {
    stubLoansApi({
      items: [loanItem("borrowed_from_someone", "Гобіт")],
      quickCounts: () => Promise.resolve(jsonResponse(sampleQuickCounts())),
      summaryOverrides: {
        borrowed: {
          ...EMPTY_DIRECTION_SUMMARY,
          overdueCount: 3,
          returningSoonCount: 4,
          totalCount: 9,
        },
      },
    });

    renderLoans("borrowed_from_someone");

    await waitFor(() => {
      expect(within(chip(quickFilters.all)).getByText("5")).toBeInTheDocument();
    });
    expect(within(chip(quickFilters.overdue)).getByText("1")).toBeInTheDocument();
    expect(within(chip(quickFilters.no_return_date)).getByText("2")).toBeInTheDocument();
    expect(within(chip(quickFilters.return_soon)).getByText("0")).toBeInTheDocument();
    expect(chip(quickFilters.return_soon)).toBeEnabled();

    const overdue = await findStatCard(stats.overdue.label);
    expect(within(overdue).getByText("3")).toBeInTheDocument();
    const returningSoon = await findStatCard(stats.returningSoon.label);
    expect(within(returningSoon).getByText("4")).toBeInTheDocument();
  });

  it("renders the chips without numbers until the first counts arrive", async () => {
    stubLoansApi({
      items: [loanItem("lent_to_someone", "Дюна")],
      quickCounts: () => new Promise<Response>(() => {}),
    });

    renderLoans("lent_to_someone");

    await screen.findByText("Дюна");
    expect(quickCountRequests()).not.toHaveLength(0);
    for (const key of ["all", "overdue", "return_soon", "no_return_date"] as const) {
      expect(within(chip(quickFilters[key])).queryByText(/^\d+$/)).not.toBeInTheDocument();
    }
  });

  it("asks for the counts of the page's own direction", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна")]);

    renderLoans("lent_to_someone");

    await waitFor(() => {
      expect(quickCountRequests()).not.toHaveLength(0);
    });
    for (const url of quickCountRequests()) {
      expect(url.searchParams.get("type")).toBe("lent_to_someone");
    }
  });

  it("asks the borrowed page for the borrowed counts", async () => {
    mockLoans([loanItem("borrowed_from_someone", "Гобіт")]);

    renderLoans("borrowed_from_someone");

    await waitFor(() => {
      expect(quickCountRequests()).not.toHaveLength(0);
    });
    for (const url of quickCountRequests()) {
      expect(url.searchParams.get("type")).toBe("borrowed_from_someone");
    }
  });

  it("sends the search to quick-counts and shows the counts it returns", async () => {
    stubLoansApi({
      items: [loanItem("lent_to_someone", "Дюна")],
      quickCounts: (url) =>
        Promise.resolve(
          jsonResponse(
            url.searchParams.get("search") === "дюна"
              ? sampleQuickCounts({ all: 2, overdue: 0 })
              : sampleQuickCounts(),
          ),
        ),
    });

    renderLoans("lent_to_someone");
    await waitFor(() => {
      expect(within(chip(quickFilters.all)).getByText("5")).toBeInTheDocument();
    });

    await userEvent.type(
      screen.getByRole("textbox", { name: messages.loans.toolbar.searchLabel.lent }),
      "дюна",
    );

    await waitFor(() => {
      expect(within(chip(quickFilters.all)).getByText("2")).toBeInTheDocument();
    });
    expect(within(chip(quickFilters.overdue)).getByText("0")).toBeInTheDocument();
    expect(quickCountRequests().at(-1)?.searchParams.get("search")).toBe("дюна");
  });

  it("never sends the selected quick filter to quick-counts", async () => {
    stubLoansApi({
      items: [loanItem("lent_to_someone", "Дюна")],
      quickCounts: () => Promise.resolve(jsonResponse(sampleQuickCounts())),
    });

    renderLoans("lent_to_someone", "?reminder=off");
    await waitFor(() => {
      expect(within(chip(quickFilters.all)).getByText("5")).toBeInTheDocument();
    });

    await userEvent.click(chip(quickFilters.overdue));

    await waitFor(() => {
      expect(listUrls().some((url) => url.includes("filter=overdue"))).toBe(true);
    });
    expect(within(chip(quickFilters.all)).getByText("5")).toBeInTheDocument();
    expect(within(chip(quickFilters.no_return_date)).getByText("2")).toBeInTheDocument();
    const requests = quickCountRequests();
    expect(requests.length).toBeGreaterThan(0);
    for (const url of requests) {
      expect(url.searchParams.has("filter")).toBe(false);
      expect(url.searchParams.has("sort")).toBe(false);
      expect(url.searchParams.has("pageSize")).toBe(false);
      expect(url.searchParams.get("reminder")).toBe("off");
    }
  });
});

describe("LoansView advanced filters", () => {
  it("keeps the draft out of the list until it is applied", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна")]);

    renderLoans("lent_to_someone");
    await openAdvancedFilters();

    await userEvent.click(await screen.findByRole("radio", { name: advanced.noteOptions.with }));

    expect(requestedUrls.every((url) => !url.includes("hasNote"))).toBe(true);

    await userEvent.click(screen.getByRole("button", { name: filters.apply }));

    await waitFor(() => {
      expect(listUrls().some((url) => url.includes("hasNote=true"))).toBe(true);
    });
    expect(await screen.findByText(activeFilters.noteWith)).toBeInTheDocument();
  });

  it("asks the API for loans with the reminder turned off", async () => {
    const { events, onUrlUpdate } = trackUrl();
    mockLoans([loanItem("lent_to_someone", "Дюна")], undefined);

    renderLoans("lent_to_someone", "", onUrlUpdate);
    await openAdvancedFilters();

    await userEvent.click(await screen.findByRole("radio", { name: advanced.reminderOptions.off }));
    await userEvent.click(screen.getByRole("button", { name: filters.apply }));

    await waitFor(() => {
      expect(events.at(-1)?.searchParams.get("reminder")).toBe("off");
    });
    await waitFor(() => {
      expect(listUrls().some((url) => url.includes("reminder=off"))).toBe(true);
    });
    expect(listUrls().every((url) => url.includes("pageNumber=1"))).toBe(true);
  });

  it("combines an advanced filter with a quick one", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна")]);

    renderLoans("lent_to_someone", "filter=overdue");
    await openAdvancedFilters();

    await userEvent.click(await screen.findByRole("radio", { name: advanced.reminderOptions.off }));
    await userEvent.click(screen.getByRole("button", { name: filters.apply }));

    await waitFor(() => {
      expect(
        listUrls().some((url) => url.includes("reminder=off") && url.includes("filter=overdue")),
      ).toBe(true);
    });
    expect(chip(quickFilters.overdue)).toHaveAttribute("data-state", "on");
  });

  it("drops one condition from its chip and keeps the rest", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна")]);

    renderLoans("lent_to_someone", "reminder=off&hasNote=true");

    const reminderChip = await screen.findByText(activeFilters.reminder.off);
    await userEvent.click(
      screen.getByRole("button", {
        name: filters.removeFilter.replace("{label}", activeFilters.reminder.off),
      }),
    );

    await waitFor(() => {
      expect(reminderChip).not.toBeInTheDocument();
    });
    expect(screen.getByText(activeFilters.noteWith)).toBeInTheDocument();
    await waitFor(() => {
      expect(
        listUrls().some((url) => url.includes("hasNote=true") && !url.includes("reminder=off")),
      ).toBe(true);
    });
  });

  it("clears the search from its field without touching the filters", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна")]);

    renderLoans("lent_to_someone", "q=дюна&reminder=off");

    await screen.findByText("Дюна");
    const search = screen.getByRole("textbox", { name: copy.toolbar.searchLabel.lent });
    expect(search).toHaveValue("дюна");
    await userEvent.click(screen.getByRole("button", { name: collection.search.clear }));

    await waitFor(() => {
      expect(listUrls().at(-1)).not.toContain("search=");
    });
    expect(search).toHaveValue("");
    expect(listUrls().at(-1)).toContain("reminder=off");
    expect(screen.getByText(activeFilters.reminder.off)).toBeInTheDocument();
  });

  it("clears search and every filter at once", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна")]);

    renderLoans("lent_to_someone", "q=дюна&reminder=off&filter=overdue");

    await userEvent.click(await screen.findByRole("button", { name: filters.clearAll }));

    await waitFor(() => {
      expect(
        listUrls().some(
          (url) =>
            !url.includes("reminder=") &&
            !url.includes("search=") &&
            !url.includes("filter=overdue"),
        ),
      ).toBe(true);
    });
    expect(screen.queryByText(activeFilters.reminder.off)).not.toBeInTheDocument();
  });

  it("clears search and filters from the no-results action in one URL update and keeps the sort", async () => {
    const { events, onUrlUpdate } = trackUrl();
    mockLoans([], { lent: { ...EMPTY_DIRECTION_SUMMARY, totalCount: 3 } });

    renderLoans("lent_to_someone", "q=дюна&filter=overdue&reminder=off&sort=title", onUrlUpdate);

    const results = await screen.findByRole("region", { name: copy.pages.lent.listHeading });
    await userEvent.click(
      await within(results).findByRole("button", { name: contentState.clearAllCriteria }),
    );

    await waitFor(() => {
      expect(events.map((event) => event.searchParams.toString())).toEqual(["sort=title"]);
    });
    await waitFor(() => {
      expect(
        screen.queryByRole("textbox", { name: copy.toolbar.searchLabel.lent }),
      ).not.toBeInTheDocument();
    });
  });

  it("counts the applied conditions on the trigger", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна")]);

    renderLoans("lent_to_someone", "reminder=off&hasNote=true&dueFrom=2026-08-01");

    const trigger = await screen.findByRole("button", { name: new RegExp(filters.trigger) });
    expect(within(trigger).getByText("3")).toBeInTheDocument();
  });

  it("leaves a backwards or unreadable date range out of that count", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна")]);

    renderLoans(
      "lent_to_someone",
      "loanFrom=2026-08-20&loanTo=2026-08-01&dueFrom=soon&reminder=off",
    );

    const trigger = await screen.findByRole("button", { name: new RegExp(filters.trigger) });
    expect(within(trigger).getByText("1")).toBeInTheDocument();
  });

  it("refuses to apply a backwards loan date and says why next to it", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна")]);

    renderLoans("lent_to_someone", "loanFrom=2026-08-20&loanTo=2026-08-01");
    await openAdvancedFilters();

    const loanDate = screen.getByRole("group", { name: advanced.sections.loanDate.lent });
    expect(within(loanDate).getByText(filters.rangeError)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: filters.apply })).toBeDisabled();
  });

  it("says the chosen person is loading while their name is on the way", async () => {
    contactPending = true;
    mockLoans([loanItem("lent_to_someone", "Дюна")]);

    renderLoans("lent_to_someone", `contactId=${CONTACT_IDS.olya}`);
    await openAdvancedFilters();

    expect(screen.getByRole("combobox", { name: advanced.sections.person.lent })).toHaveAttribute(
      "placeholder",
      messages.common.loading,
    );
  });

  it("names the chosen person once their name arrives", async () => {
    mockLoans([loanItem("lent_to_someone", "Дюна")]);

    renderLoans("lent_to_someone", `contactId=${CONTACT_IDS.olya}`);
    await openAdvancedFilters();

    const picker = screen.getByRole("combobox", { name: advanced.sections.person.lent });
    await waitFor(() => expect(picker).toHaveValue("Оля"));
    expect(picker).toHaveAttribute("placeholder", advanced.person.placeholder);
  });
});

describe("LoansView in the profile time zone", () => {
  beforeEach(() => {
    vi.setSystemTime(PINNED_CLOCK.kyivPastMidnight);
  });

  it("counts a loan as overdue once the Kyiv day has moved past its due date", async () => {
    profileTimeZone = "Europe/Kyiv";
    mockLoans([
      loanItem("lent_to_someone", "Дюна", {
        expectedReturnDate: "2026-11-15",
        loanUiStatus: "overdue",
      }),
    ]);

    renderLoans("lent_to_someone");

    const card = await findLoanCard("Дюна");
    expect(within(card).getByText("Прострочено на 1 день")).toBeInTheDocument();
  });

  it("reads the same loan as due today for a reader whose profile is on UTC", async () => {
    profileTimeZone = "UTC";
    mockLoans([
      loanItem("lent_to_someone", "Дюна", {
        expectedReturnDate: "2026-11-15",
        loanUiStatus: "return_soon",
      }),
    ]);

    renderLoans("lent_to_someone");

    const card = await findLoanCard("Дюна");
    expect(await within(card).findByText(row.term.today)).toBeInTheDocument();
  });
});

describe("LoansView first actions on an empty page", () => {
  it("opens the book step of the lend dialog when an owned book can be lent", async () => {
    mockLoans([]);
    renderLoans("lent_to_someone");

    await userEvent.click(
      await screen.findByRole("button", { name: copy.states.typeEmpty.lent.cta }),
    );

    expect(
      await screen.findByRole("dialog", {
        name: messages.books.details.loan.bookStep.lent.multiTitle,
      }),
    ).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("opens the create form with the lent status when no owned book can be lent", async () => {
    lendCandidates = [];
    mockLoans([]);
    renderLoans("lent_to_someone");

    await userEvent.click(
      await screen.findByRole("button", { name: copy.states.typeEmpty.lent.cta }),
    );

    expect(push).toHaveBeenCalledWith("/books/new?ownershipStatus=lent_to_someone");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("opens the create form with the borrowed status from the empty borrowed page", async () => {
    mockLoans([]);
    renderLoans("borrowed_from_someone");

    await userEvent.click(
      await screen.findByRole("button", { name: copy.states.typeEmpty.borrowed.cta }),
    );

    expect(push).toHaveBeenCalledWith("/books/new?ownershipStatus=borrowed_from_someone");
  });

  it("keeps the borrowed add action when lent loans exist", async () => {
    mockLoans([], { lent: { ...EMPTY_DIRECTION_SUMMARY, totalCount: 3 } });
    renderLoans("borrowed_from_someone");

    expect(
      await screen.findByRole("button", { name: copy.states.typeEmpty.borrowed.cta }),
    ).toBeInTheDocument();
  });

  it("leads to all books from an empty page when the library has books", async () => {
    mockLoans([]);
    renderLoans("borrowed_from_someone");

    await userEvent.click(await screen.findByRole("button", { name: copy.states.empty.secondary }));

    expect(push).toHaveBeenCalledWith("/books");
  });

  it("drops the all-books path from an empty page when the library has no books", async () => {
    libraryTotal = 0;
    lendCandidates = [];
    mockLoans([]);
    renderLoans("lent_to_someone");

    await screen.findByRole("button", { name: copy.states.typeEmpty.lent.cta });

    expect(
      screen.queryByRole("button", { name: copy.states.empty.secondary }),
    ).not.toBeInTheDocument();
  });
});

describe("LoansView Clear all on an empty page", () => {
  it.each([
    { direction: "borrowed", type: "borrowed_from_someone" },
    { direction: "lent", type: "lent_to_someone" },
  ] as const)(
    "moves focus to the $type list when Clear all hides the toolbar of a page without loans",
    async ({ direction, type }) => {
      mockLoans([]);
      renderLoans(type, "?reminder=off");

      const chips = await screen.findByRole("group", { name: filters.activeLabel });
      await userEvent.click(within(chips).getByRole("button", { name: filters.clearAll }));

      await waitFor(() =>
        expect(
          screen.getByRole("region", { name: copy.pages[direction].listHeading }),
        ).toHaveFocus(),
      );
      expect(
        screen.queryByRole("textbox", { name: copy.toolbar.searchLabel[direction] }),
      ).not.toBeInTheDocument();
    },
  );
});

function chip(label: string): HTMLElement {
  return screen.getByRole("radio", { name: chipName(label) });
}

function chipName(label: string): (name: string) => boolean {
  return (name) => name.startsWith(label);
}

function contactsPage() {
  return {
    counts: { active: 1, all: 1, archived: 0 },
    items: [
      {
        activeBorrowedCount: 1,
        activeLentCount: 1,
        archivedAt: null,
        contact: null,
        createdAt: "2026-01-01T10:00:00.000Z",
        id: CONTACT_IDS.olya,
        loanCount: 1,
        name: "Оля",
        updatedAt: "2026-01-01T10:00:00.000Z",
      },
    ],
    page: 1,
    pagesCount: 1,
    pageSize: 20,
    totalCount: 1,
  };
}

function contactView(): LoanContactView {
  return {
    archivedAt: null,
    contact: null,
    createdAt: "2026-01-01T10:00:00.000Z",
    id: CONTACT_IDS.olya,
    loanCount: 1,
    name: "Оля",
    updatedAt: "2026-01-01T10:00:00.000Z",
  };
}

function countedQuickCounts(items: LoanListItemView[], url: URL): LoansQuickCounts {
  const type = url.searchParams.get("type");
  return {
    all: items.filter((item) => item.type === type).length,
    no_return_date: 0,
    overdue: 0,
    return_soon: 0,
  };
}

function countedStats(items: LoanListItemView[], type: LoanType): LoanDirectionSummary {
  return {
    ...EMPTY_DIRECTION_SUMMARY,
    totalCount: items.filter((item) => item.type === type).length,
  };
}

function dueIn(offset: number): { display: string; iso: string } {
  const date = addDays(new Date(), offset);
  const display = new Intl.DateTimeFormat("uk", { day: "numeric", month: "short", year: "numeric" })
    .format(date)
    .replace(/\s+/g, " ");
  return { display, iso: format(date, "yyyy-MM-dd") };
}

function extendedBookView() {
  return makeBookView({
    loanInfo: {
      contact: null,
      expectedReturnDate: isoDaysFromToday(12),
      loanContactId: CONTACT_IDS.olya,
      loanDate: isoDaysFromToday(-3),
      loanType: "lent_to_someone",
      loanUiStatus: "on_time",
      note: null,
      personName: "Оля",
      remindBeforeDays: null,
      remindToReturn: false,
    },
    ownershipStatus: "lent_to_someone",
  });
}

function findChip(label: string): Promise<HTMLElement> {
  return screen.findByRole("radio", { name: chipName(label) });
}

async function findLoanCard(title: string): Promise<HTMLElement> {
  const card = (await screen.findByText(title)).closest<HTMLElement>("article");
  if (card === null) throw new Error(`Loan card not found: ${title}`);
  return card;
}

function findSidebarBlock(title: string): Promise<HTMLElement> {
  return waitFor(() => {
    const block = within(sidebar()).getByText(title).closest<HTMLElement>("section");
    if (block === null) throw new Error(`Sidebar block not found: ${title}`);
    if (block.querySelector('[data-slot="skeleton"]') !== null) {
      throw new Error(`Sidebar block is still loading: ${title}`);
    }
    return block;
  });
}

function findStatCard(label: string): Promise<HTMLElement> {
  return waitFor(() => {
    const card = screen
      .getAllByText(label)
      .map((node) => node.closest<HTMLElement>('[data-slot="stat-card"]'))
      .find((node) => node !== null);
    if (card === undefined) throw new Error(`Stat card not found: ${label}`);
    return card;
  });
}

function historyOverview(): LoanHistoryOverviewView {
  return {
    duration: { averageDays: null, longestDays: null, shortestDays: null },
    reliability: { lateCount: 0, noDueDateCount: 0, onTimeCount: 0, onTimePercent: null },
    summary: {
      averageDelayDays: null,
      averageDurationDays: null,
      borrowedCount: 0,
      durationCount: 0,
      lateCount: 0,
      lentCount: 0,
      noDueDateCount: 0,
      onTimeCount: 0,
      onTimePercent: null,
      totalCompleted: 0,
    },
    topPeople: [],
  };
}

function isoDaysFromToday(offset: number): string {
  return format(addDays(new Date(), offset), "yyyy-MM-dd");
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function libraryBooksPage(items: BookView[]) {
  return {
    items,
    page: 1,
    pagesCount: items.length > 0 ? 1 : 0,
    pageSize: 20,
    totalCount: items.length,
  };
}

function libraryOverview(total: number) {
  return {
    recentlyAdded: [],
    summary: {
      borrowed: 0,
      favorites: 0,
      finished: 0,
      inTransit: 0,
      reading: 0,
      series: 0,
      solo: 0,
      total,
      wantToBuy: 0,
      wantToRead: 0,
    },
    topGenres: [],
    topTags: [],
  };
}

function listUrl(): string {
  const [found] = listUrls();
  if (found === undefined) throw new Error("the loans list was never requested");
  return found;
}

function listUrls(): string[] {
  return requestedUrls.filter(
    (url) =>
      url.includes("/api/loans") &&
      !url.includes("/api/loans/summary") &&
      !url.includes("/api/loans/quick-counts"),
  );
}

function loanItem(
  type: LoanType,
  title: string,
  overrides: Partial<LoanListItemView> = {},
): LoanListItemView {
  return {
    book: {
      cover: null,
      firstAuthorName: "Дж. Р. Р. Толкін",
      id: `book-${title}`,
      originalTitle: null,
      ownershipStatus: "owned",
      publisher: null,
      title,
    },
    contact: null,
    createdAt: "2026-01-05T10:00:00.000Z",
    expectedReturnDate: "2026-02-01",
    id: `loan-${title}`,
    loanContactId: CONTACT_IDS.olya,
    loanDate: "2026-01-05",
    loanUiStatus: "on_time",
    note: null,
    personName: "Оля",
    remindBeforeDays: null,
    remindToReturn: false,
    type,
    updatedAt: "2026-01-05T10:00:00.000Z",
    ...overrides,
  };
}

function loansPage(items: LoanListItemView[], url: string) {
  const params = new URL(url, "http://localhost").searchParams;
  const pageSize = Number(params.get("pageSize") ?? LOANS_PAGE_SIZE);
  const page = Number(params.get("pageNumber") ?? 1);

  return {
    items: items.slice((page - 1) * pageSize, page * pageSize),
    page,
    pagesCount: Math.ceil(items.length / pageSize),
    pageSize,
    totalCount: items.length,
  };
}

function mockLoans(items: LoanListItemView[], summaryOverrides?: Partial<LoansSummaryView>) {
  stubLoansApi({
    items,
    quickCounts: (url) => Promise.resolve(jsonResponse(countedQuickCounts(items, url))),
    summaryOverrides,
  });
}

async function openAdvancedFilters(): Promise<void> {
  await userEvent.click(await screen.findByRole("button", { name: new RegExp(filters.trigger) }));
  await screen.findByRole("dialog", { name: filters.title });
}

function openContactLabel(name: string): string {
  return contactDrawer.openContact.replace("{name}", name);
}

async function openLoanMenu(title: string): Promise<void> {
  const card = await findLoanCard(title);
  const [trigger] = within(card).getAllByRole("button", { name: messages.loans.actions.menu });
  await userEvent.click(trigger ?? card);
}

function personFilterLabel(name: string): string {
  return people.filter.replace("{name}", name);
}

function quickCountRequests(): URL[] {
  return requestedUrls
    .filter((url) => url.includes("/api/loans/quick-counts"))
    .map((url) => new URL(url, "http://localhost"));
}

function renderLoans(type: LoanType, searchParams = "", onUrlUpdate?: OnUrlUpdateFunction) {
  return renderWithProviders(
    <NuqsTestingAdapter hasMemory onUrlUpdate={onUrlUpdate} searchParams={searchParams}>
      <LoansView type={type} />
    </NuqsTestingAdapter>,
  );
}

function sampleQuickCounts(overrides: Partial<LoansQuickCounts> = {}): LoansQuickCounts {
  return { all: 5, no_return_date: 2, overdue: 1, return_soon: 0, ...overrides };
}

function sidebar(): HTMLElement {
  return screen.getByRole("complementary", { name: copy.sidebar.label });
}

function stubLoansApi({
  items,
  quickCounts,
  summaryOverrides,
}: {
  items: LoanListItemView[];
  quickCounts: (url: URL) => Promise<Response>;
  summaryOverrides?: Partial<LoansSummaryView>;
}) {
  const summary: LoansSummaryView = {
    borrowed: countedStats(items, "borrowed_from_someone"),
    lent: countedStats(items, "lent_to_someone"),
    ...summaryOverrides,
  };

  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.includes("/api/profile/settings")) {
        return Promise.resolve(
          jsonResponse({ ...defaultUserProfileSettings, timezone: profileTimeZone }),
        );
      }
      if (url.includes("/api/loans/summary")) {
        return Promise.resolve(
          summaryStatus === 200 ? jsonResponse(summary) : jsonResponse({}, summaryStatus),
        );
      }
      if (url.includes("/api/loans/quick-counts")) {
        return quickCounts(new URL(url, "http://localhost"));
      }
      if (url.includes("/api/loans/contacts?")) {
        return Promise.resolve(jsonResponse(contactsPage()));
      }
      if (url.includes("/api/loans/contacts/")) {
        if (contactPending) return new Promise<Response>(() => undefined);
        return Promise.resolve(jsonResponse(contactView()));
      }
      if (url.includes("/api/loans/history/overview")) {
        return Promise.resolve(jsonResponse(historyOverview()));
      }
      if (url.includes("/api/loans")) {
        return Promise.resolve(
          listStatus === 200 ? jsonResponse(loansPage(items, url)) : jsonResponse({}, listStatus),
        );
      }
      if (url.includes("/loan/extend") || url.includes("/loan/reminder")) {
        return Promise.resolve(jsonResponse(extendedBookView()));
      }
      const { pathname } = new URL(url, "http://localhost");
      if (pathname === "/api/books/overview") {
        return Promise.resolve(jsonResponse(libraryOverview(libraryTotal)));
      }
      if (pathname === "/api/books") {
        return Promise.resolve(jsonResponse(libraryBooksPage(lendCandidates)));
      }
      return Promise.reject(new Error(`unexpected fetch: ${url}`));
    }),
  );
}

function trackUrl() {
  const events: UrlUpdateEvent[] = [];
  const onUrlUpdate: OnUrlUpdateFunction = (event) => {
    events.push(event);
  };
  return { events, onUrlUpdate };
}
