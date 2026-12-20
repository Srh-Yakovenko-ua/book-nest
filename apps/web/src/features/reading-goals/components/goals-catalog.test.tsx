import "@testing-library/jest-dom/vitest";

import type { CustomListCard, Nullable, ReadingGoalListItem } from "@app/shared";
import type { UrlUpdateEvent } from "nuqs/adapters/testing";
import type { ReactNode } from "react";

import { createTranslator } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeCustomListCard } from "@/features/lists/model/lists.fixtures";
import messages from "@/messages/uk.json";
import {
  mockIntersectionObserver,
  renderWithProviders,
  screen,
  userEvent,
  waitFor,
  within,
} from "@/test-utils";

import { makeReadingGoalListItem, makeReadingGoalsOverview } from "../model/reading-goals.fixtures";
import { GoalsCatalog } from "./goals-catalog";

const { routerPush } = vi.hoisted(() => ({ routerPush: vi.fn() }));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
  useRouter: () => ({ push: routerPush, replace: vi.fn() }),
}));

const fetchMock = vi.fn();
const viewport = mockIntersectionObserver();

const FIRST_GOAL = makeReadingGoalListItem({ id: "goal-1", name: "Осінній марафон" });
const SECOND_GOAL = makeReadingGoalListItem({ id: "goal-2", name: "Зимові детективи" });

const translateGoals = createTranslator({ locale: "uk", messages, namespace: "goals" });
const translateContentState = createTranslator({
  locale: "uk",
  messages,
  namespace: "common.contentState",
});

const catalogCopy = messages.goals.catalog;

const collectionCopy = messages.common.collection;

const SUCCESS_RATE_EXPLANATION =
  "Рахуються виконані й прострочені цілі, також в архіві. Активні й заархівовані до підсумку не рахуються.";

const EMPTY_ILLUSTRATION = {
  error: "error-generic.png",
  filtered: "empty-search.png",
  firstGoal: "goal-first-goal-empty-state.png",
} as const;

const FILLED_LIST = makeCustomListCard({ bookCount: 3, id: "list-1", name: "Осіннє читання" });

let respondToCatalog: (url: URL) => Response;
let respondToOverview: () => Response;
let respondToPresence: (url: URL) => Response;
let libraryTotal: number;
let eligibleLists: CustomListCard[];

function catalogPage(items: ReadingGoalListItem[], nextCursor: Nullable<string> = null) {
  return { items, nextCursor };
}

function catalogPageRequests(): URL[] {
  return catalogRequests().filter((url) => !isPresenceRequest(url));
}

function catalogRequests(): URL[] {
  return fetchMock.mock.calls
    .map(([input]) => new URL(String(input), "http://localhost"))
    .filter((url) => url.pathname === "/api/goals");
}

function isPresenceRequest(url: URL): boolean {
  return url.searchParams.get("limit") === "1" && !url.searchParams.has("status");
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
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

function listsPage(items: CustomListCard[]) {
  return { items, page: 1, pagesCount: 1, pageSize: 24, totalCount: items.length };
}

function renderCatalog(searchParams = "", events: UrlUpdateEvent[] = []) {
  return renderWithProviders(
    <NuqsTestingAdapter
      hasMemory
      onUrlUpdate={(event) => events.push(event)}
      searchParams={searchParams}
    >
      <GoalsCatalog />
    </NuqsTestingAdapter>,
  );
}

function twoPageCatalog(url: URL): Response {
  return url.searchParams.get("cursor") === "cursor-2"
    ? jsonResponse(catalogPage([SECOND_GOAL]))
    : jsonResponse(catalogPage([FIRST_GOAL], "cursor-2"));
}

beforeEach(() => {
  respondToOverview = () => jsonResponse(makeReadingGoalsOverview());
  respondToCatalog = () => jsonResponse(catalogPage([FIRST_GOAL]));
  respondToPresence = (url) => respondToCatalog(url);
  libraryTotal = 3;
  eligibleLists = [FILLED_LIST];

  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname === "/api/goals/overview") return Promise.resolve(respondToOverview());
    if (url.pathname === "/api/goals") {
      return Promise.resolve(
        isPresenceRequest(url) ? respondToPresence(url) : respondToCatalog(url),
      );
    }
    if (url.pathname === "/api/books/overview") {
      return Promise.resolve(jsonResponse(libraryOverview(libraryTotal)));
    }
    if (url.pathname === "/api/lists") {
      return Promise.resolve(jsonResponse(listsPage(eligibleLists)));
    }
    return Promise.reject(new Error(`unexpected ${url.pathname}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("GoalsCatalog pagination", () => {
  it("asks for the first page without a cursor and twenty goals per page", async () => {
    renderCatalog();

    expect(await screen.findByRole("link", { name: "Осінній марафон" })).toHaveAttribute(
      "href",
      "/goals/goal-1",
    );
    const [firstRequest] = catalogPageRequests();
    expect(firstRequest?.searchParams.get("limit")).toBe("20");
    expect(firstRequest?.searchParams.get("sort")).toBe("created_desc");
    expect(firstRequest?.searchParams.has("cursor")).toBe(false);
    expect(firstRequest?.searchParams.has("status")).toBe(false);
  });

  it("sends the returned cursor for the next page and keeps the loaded one", async () => {
    respondToCatalog = twoPageCatalog;

    renderCatalog();
    await screen.findByRole("link", { name: "Осінній марафон" });
    viewport.enterViewport();

    expect(await screen.findByRole("link", { name: "Зимові детективи" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Осінній марафон" })).toBeInTheDocument();
    expect(catalogPageRequests().map((url) => url.searchParams.get("cursor"))).toEqual([
      null,
      "cursor-2",
    ]);
  });

  it("starts over without a cursor when the status changes and replaces the history entry", async () => {
    const events: UrlUpdateEvent[] = [];
    respondToCatalog = twoPageCatalog;

    renderCatalog("", events);
    await screen.findByRole("link", { name: "Осінній марафон" });
    viewport.enterViewport();
    await screen.findByRole("link", { name: "Зимові детективи" });

    await userEvent.click(screen.getByRole("radio", { name: "Прострочені" }));

    await waitFor(() =>
      expect(catalogRequests().some((url) => url.searchParams.get("status") === "expired")).toBe(
        true,
      ),
    );
    const [firstExpiredRequest] = catalogRequests().filter(
      (url) => url.searchParams.get("status") === "expired",
    );
    expect(firstExpiredRequest?.searchParams.has("cursor")).toBe(false);
    expect(events.at(-1)?.searchParams.get("status")).toBe("expired");
    expect(events.at(-1)?.options.history).toBe("replace");
  });

  it("counts only the loaded goals until the last page and never takes a total from the overview", async () => {
    respondToCatalog = twoPageCatalog;

    renderCatalog();
    await screen.findByRole("link", { name: "Осінній марафон" });

    expect(screen.getByText(translateContentState("shown", { count: 1 }))).toBeInTheDocument();
    for (const overviewTotal of [3, 5, 8]) {
      expect(
        screen.queryByText(translateGoals("catalog.results.total", { count: overviewTotal })),
      ).not.toBeInTheDocument();
    }
    expect(
      screen.queryByText(translateGoals("catalog.results.total", { count: 1 })),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(catalogCopy.allShown)).not.toBeInTheDocument();

    viewport.enterViewport();

    expect(
      await screen.findByText(translateGoals("catalog.results.total", { count: 2 })),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(translateContentState("shown", { count: 2 })),
    ).not.toBeInTheDocument();
    expect(screen.getByText(catalogCopy.allShown)).toBeInTheDocument();
  });

  it("names the exact total of a single complete page without the end line", async () => {
    renderCatalog();
    await screen.findByRole("link", { name: "Осінній марафон" });

    expect(
      screen.getByText(translateGoals("catalog.results.total", { count: 1 })),
    ).toBeInTheDocument();
    expect(screen.queryByText(catalogCopy.allShown)).not.toBeInTheDocument();
  });
});

describe("GoalsCatalog overview", () => {
  it("shows the four server figures regardless of the status filter", async () => {
    renderCatalog("status=archived");

    expect(await screen.findByText("83%")).toBeInTheDocument();
    expect(screen.getByText("Потребують уваги")).toBeInTheDocument();
    expect(screen.getByText("5 із 6 цілей із підсумком")).toBeInTheDocument();
    expect(screen.getByText(SUCCESS_RATE_EXPLANATION)).toBeInTheDocument();
  });

  it("shows 0% with the finished goals behind it when none of them succeeded", async () => {
    respondToOverview = () =>
      jsonResponse(
        makeReadingGoalsOverview({
          success: { finishedGoals: 2, successfulGoals: 0, successRatePercent: 0 },
        }),
      );

    renderCatalog();

    expect(await screen.findByText("0%")).toBeInTheDocument();
    expect(screen.getByText("0 із 2 цілей із підсумком")).toBeInTheDocument();
    expect(screen.getByText(SUCCESS_RATE_EXPLANATION)).toBeInTheDocument();
    expect(screen.queryByText("—")).not.toBeInTheDocument();
  });

  it("shows a dash and a hint instead of 0% when no goal has finished yet", async () => {
    respondToOverview = () =>
      jsonResponse(
        makeReadingGoalsOverview({
          success: { finishedGoals: 0, successfulGoals: 0, successRatePercent: 0 },
        }),
      );

    renderCatalog();

    expect(await screen.findByText("—")).toBeInTheDocument();
    expect(screen.getByText("Ще немає цілей із підсумком")).toBeInTheDocument();
    expect(screen.queryByText("0%")).toBeNull();
  });

  it("explains a projected delay that needs attention with its days and source list", async () => {
    respondToOverview = () =>
      jsonResponse(
        makeReadingGoalsOverview({
          attention: [
            {
              goalId: "goal-3",
              goalName: null,
              listName: "Детективи на зиму",
              messageData: { lateDays: 15, remainingCount: 3, targetCount: 5 },
              reason: "projected_late",
              severity: "high",
            },
          ],
        }),
      );

    renderCatalog();

    const item = await screen.findByRole("link", {
      name: new RegExp(translateGoals("fallbackTitle", { count: 5 })),
    });
    expect(item).toHaveAttribute("href", "/goals/goal-3");
    expect(within(item).getByText("Детективи на зиму")).toBeInTheDocument();
    expect(
      within(item).getByText(
        new RegExp(translateGoals("catalog.attention.reasons.projectedLateDays", { count: 15 })),
      ),
    ).toBeInTheDocument();
  });
});

describe("GoalsCatalog states", () => {
  it("offers a retry when the catalog fails and asks for it again", async () => {
    respondToCatalog = () => jsonResponse({ message: "boom" }, 500);

    renderCatalog();

    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("Не вдалося завантажити цілі")).toBeInTheDocument();
    const requestsBeforeRetry = catalogRequests().length;

    await userEvent.click(within(alert).getByRole("button", { name: "Спробувати ще раз" }));

    await waitFor(() => expect(catalogRequests().length).toBeGreaterThan(requestsBeforeRetry));
  });

  it("hides the status chips behind a failed catalog without a status but keeps the overview", async () => {
    respondToCatalog = () => jsonResponse({ message: "boom" }, 500);

    renderCatalog();

    await screen.findByRole("alert");
    expect(screen.queryByRole("radio", { name: catalogCopy.filters.all })).not.toBeInTheDocument();
    expect(await screen.findByText("83%")).toBeInTheDocument();
  });

  it("keeps the status chips over a failed catalog with a picked status", async () => {
    respondToCatalog = () => jsonResponse({ message: "boom" }, 500);

    renderCatalog("status=completed");

    await screen.findByText(catalogCopy.error.title);
    expect(screen.getByRole("radio", { name: catalogCopy.filters.completed })).toBeChecked();
  });

  it("shows one error for a failed catalog and overview and retries both from it", async () => {
    respondToCatalog = () => jsonResponse({ message: "boom" }, 500);
    respondToOverview = () => jsonResponse({ message: "boom" }, 500);

    const { queryClient } = renderCatalog();

    await screen.findByText(catalogCopy.error.title);
    await waitFor(() =>
      expect(queryClient.getQueryState(["/api/goals", "overview"])?.status).toBe("error"),
    );
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.queryByText(catalogCopy.kpi.loadError)).not.toBeInTheDocument();
    respondToCatalog = () => jsonResponse(catalogPage([FIRST_GOAL]));
    respondToOverview = () => jsonResponse(makeReadingGoalsOverview());

    await userEvent.click(screen.getByRole("button", { name: catalogCopy.error.retry }));

    expect(await screen.findByRole("link", { name: "Осінній марафон" })).toBeInTheDocument();
    expect(await screen.findByText("83%")).toBeInTheDocument();
  });

  it("keeps the goals and offers a retry when refreshing them fails", async () => {
    const { queryClient } = renderCatalog();
    await screen.findByRole("link", { name: "Осінній марафон" });
    respondToCatalog = () => jsonResponse({ message: "boom" }, 500);

    await queryClient.refetchQueries({ queryKey: ["/api/goals", "catalog"] });

    expect(await screen.findByText(messages.common.refetchError)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Осінній марафон" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps the overview figures with one notice when refreshing them fails", async () => {
    const { queryClient } = renderCatalog();
    expect(await screen.findByText("83%")).toBeInTheDocument();
    respondToOverview = () => jsonResponse({ message: "boom" }, 500);

    await queryClient.refetchQueries({ queryKey: ["/api/goals", "overview"] });

    expect(await screen.findByText(messages.common.refetchError)).toBeInTheDocument();
    expect(screen.getAllByText(messages.common.refetchError)).toHaveLength(1);
    expect(screen.getByText("83%")).toBeInTheDocument();
    expect(screen.queryByText(catalogCopy.kpi.loadError)).not.toBeInTheDocument();
  });

  it("tells a reader with no goals apart from an empty status filter", async () => {
    respondToCatalog = () => jsonResponse(catalogPage([]));

    const { unmount } = renderCatalog();
    expect(await screen.findByText(catalogCopy.empty.title)).toBeInTheDocument();
    unmount();

    respondToPresence = () => jsonResponse(catalogPage([FIRST_GOAL]));
    renderCatalog("status=archived");
    expect(await screen.findByText("Архів порожній")).toBeInTheDocument();
    expect(screen.getByText(catalogCopy.filteredEmpty.description)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Показати всі цілі" }));

    await waitFor(() =>
      expect(catalogPageRequests().at(-1)?.searchParams.has("status")).toBe(false),
    );
  });

  it.each([
    { status: "completed", title: "Поки немає виконаних цілей" },
    { status: "expired", title: "Немає цілей із цим статусом" },
    { status: "active", title: "Немає цілей із цим статусом" },
  ])("titles an empty $status filter for what it filters", async ({ status, title }) => {
    respondToCatalog = () => jsonResponse(catalogPage([]));
    respondToPresence = () => jsonResponse(catalogPage([FIRST_GOAL]));

    renderCatalog(`status=${status}`);

    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Показати всі цілі" })).toBeInTheDocument();
  });

  it("labels an archived goal without a result and a deleted source list", async () => {
    respondToCatalog = () =>
      jsonResponse(
        catalogPage([
          makeReadingGoalListItem({
            archivedAt: "2026-10-01T09:00:00.000Z",
            daysLeft: null,
            list: null,
            name: "Літні класики",
            pace: null,
            result: null,
            sourceListState: "missing",
            status: "archived",
          }),
        ]),
      );

    renderCatalog();

    await screen.findByRole("link", { name: "Літні класики" });
    expect(screen.getByText("Заархівована")).toBeInTheDocument();
    expect(screen.getByText("Без результату")).toBeInTheDocument();
    expect(screen.getByText("Вихідний список видалено")).toBeInTheDocument();
  });

  it("titles an unnamed goal by its target and shows the deadline and list apart", async () => {
    respondToCatalog = () =>
      jsonResponse(
        catalogPage([
          makeReadingGoalListItem({ name: null, sourceListState: "active", targetCount: 8 }),
        ]),
      );

    renderCatalog();

    expect(
      await screen.findByRole("link", { name: translateGoals("fallbackTitle", { count: 8 }) }),
    ).toHaveAttribute("href", "/goals/goal-1");
    expect(screen.getByRole("link", { name: "Книги на осінь" })).toHaveAttribute(
      "href",
      "/lists/list-1",
    );
    expect(
      screen.getByText(translateGoals("catalog.card.deadline", { date: "30 лист. 2026 р." })),
    ).toBeInTheDocument();
  });
});

describe("GoalsCatalog illustrations", () => {
  it("greets a reader with no goals with the first-goal art", async () => {
    respondToCatalog = () => jsonResponse(catalogPage([]));

    renderCatalog();

    await screen.findByText(catalogCopy.empty.title);
    expect(screen.getByRole("presentation")).toHaveAttribute(
      "src",
      expect.stringContaining(EMPTY_ILLUSTRATION.firstGoal),
    );
  });

  it("leaves the first-goal empty state as the only create button", async () => {
    respondToCatalog = () => jsonResponse(catalogPage([]));

    renderCatalog();

    await screen.findByText(catalogCopy.empty.title);
    expect(screen.getAllByRole("button", { name: catalogCopy.empty.create })).toHaveLength(1);
  });

  it("keeps the search art for a status filter that matches nothing", async () => {
    respondToCatalog = () => jsonResponse(catalogPage([]));
    respondToPresence = () => jsonResponse(catalogPage([FIRST_GOAL]));

    renderCatalog("status=archived");

    expect(await screen.findByText("Архів порожній")).toBeInTheDocument();
    expect(screen.getByRole("presentation")).toHaveAttribute(
      "src",
      expect.stringContaining(EMPTY_ILLUSTRATION.filtered),
    );
    expect(screen.getByRole("button", { name: "Показати всі цілі" })).toBeInTheDocument();
  });

  it("keeps the generic error art when the catalog fails", async () => {
    respondToCatalog = () => jsonResponse({ message: "boom" }, 500);

    renderCatalog();

    const alert = await screen.findByRole("alert");
    expect(within(alert).getByRole("presentation")).toHaveAttribute(
      "src",
      expect.stringContaining(EMPTY_ILLUSTRATION.error),
    );
  });
});

describe("GoalsCatalog accessible names", () => {
  it("names each goal card after its title, an unnamed one after its target", async () => {
    const unnamedTitle = translateGoals("fallbackTitle", { count: 8 });
    respondToCatalog = () =>
      jsonResponse(
        catalogPage([
          FIRST_GOAL,
          makeReadingGoalListItem({ id: "goal-2", name: null, targetCount: 8 }),
        ]),
      );

    renderCatalog();

    const named = await screen.findByRole("article", { name: "Осінній марафон" });
    const unnamed = screen.getByRole("article", { name: unnamedTitle });
    expect(within(named).getByRole("link", { name: "Осінній марафон" })).toHaveAttribute(
      "href",
      "/goals/goal-1",
    );
    expect(within(unnamed).getByRole("link", { name: unnamedTitle })).toHaveAttribute(
      "href",
      "/goals/goal-2",
    );
  });

  it("names the risk level of each attention item next to its reason", async () => {
    respondToOverview = () =>
      jsonResponse(
        makeReadingGoalsOverview({
          attention: [
            {
              goalId: "goal-3",
              goalName: "Нічні детективи",
              listName: null,
              messageData: {},
              reason: "behind_schedule",
              severity: "high",
            },
            {
              goalId: "goal-4",
              goalName: "Поезія на зиму",
              listName: null,
              messageData: {},
              reason: "required_pace_high",
              severity: "medium",
            },
          ],
        }),
      );

    renderCatalog();

    const highRisk = await screen.findByRole("link", { name: /Нічні детективи/ });
    const mediumRisk = screen.getByRole("link", { name: /Поезія на зиму/ });
    expect(
      within(highRisk).getByRole("img", { name: messages.goals.risk.high }),
    ).toBeInTheDocument();
    expect(
      within(highRisk).getByText(catalogCopy.attention.reasons.behindSchedule),
    ).toBeInTheDocument();
    expect(
      within(mediumRisk).getByRole("img", { name: messages.goals.risk.medium }),
    ).toBeInTheDocument();
    expect(
      within(mediumRisk).getByText(catalogCopy.attention.reasons.requiredPaceHigh),
    ).toBeInTheDocument();
  });
});

describe("GoalsCatalog return state", () => {
  it("hands the filtered status and the view to the goal it opens", async () => {
    renderCatalog("status=completed&view=list");

    const title = await screen.findByRole("link", { name: "Осінній марафон" });
    const detailUrl = new URL(title.getAttribute("href") ?? "", "http://localhost");

    expect(detailUrl.pathname).toBe("/goals/goal-1");
    expect(detailUrl.searchParams.get("catalog")).toBe("status=completed&view=list");
  });
});

describe("GoalsCatalog first step", () => {
  const { empty } = catalogCopy;

  beforeEach(() => {
    respondToCatalog = () => jsonResponse(catalogPage([]));
  });

  it("opens the create form when the account has no books", async () => {
    libraryTotal = 0;
    renderCatalog();
    await screen.findByRole("heading", { name: empty.noBooks.title });

    await userEvent.click(screen.getByRole("button", { name: messages.books.firstBook.cta }));

    expect(routerPush).toHaveBeenCalledWith("/books/new");
  });

  it("leads to the lists when no list holds books yet", async () => {
    eligibleLists = [];
    renderCatalog();
    await screen.findByRole("heading", { name: empty.noLists.title });

    await userEvent.click(screen.getByRole("button", { name: empty.noLists.cta }));

    expect(routerPush).toHaveBeenCalledWith("/lists");
  });

  it("explains that a list has to be created or filled before a goal", async () => {
    eligibleLists = [];
    renderCatalog();
    await screen.findByRole("heading", { name: empty.noLists.title });

    expect(screen.getByText(empty.noLists.description)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: empty.create })).not.toBeInTheDocument();
  });

  it("opens the list picker from the empty state once a list holds books", async () => {
    renderCatalog();
    await screen.findByRole("heading", { name: empty.title });

    await userEvent.click(screen.getByRole("button", { name: empty.create }));

    expect(
      await screen.findByRole("dialog", { name: messages.goals.picker.title }),
    ).toBeInTheDocument();
  });

  it("returns focus to the empty-state create button when the picker closes", async () => {
    renderCatalog();
    await screen.findByRole("heading", { name: empty.title });
    await userEvent.click(screen.getByRole("button", { name: empty.create }));
    await screen.findByRole("dialog", { name: messages.goals.picker.title });

    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.getByRole("button", { name: empty.create })).toHaveFocus());
  });
});

describe("GoalsCatalog empty archive", () => {
  const { empty, filteredEmpty, filters, kpi, noGoalsFiltered, sort } = catalogCopy;
  const archivedTitle = filteredEmpty.titles.archived;
  const archivedGoalName = "Літні класики";

  beforeEach(() => {
    respondToCatalog = () => jsonResponse(catalogPage([]));
  });

  it("tells a reader without goals the archive is empty and keeps the toolbar", async () => {
    renderCatalog("status=archived");

    expect(await screen.findByRole("heading", { name: archivedTitle })).toBeInTheDocument();
    expect(screen.getByText(noGoalsFiltered.description)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: filteredEmpty.showAll })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: catalogCopy.create })).toHaveLength(1);
    expect(screen.getByRole("radio", { name: filters.archived })).toBeChecked();
    expect(screen.getByRole("combobox", { name: sort.label })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: kpi.label })).not.toBeInTheDocument();
  });

  it("opens the list picker from the header create button over an empty archive", async () => {
    renderCatalog("status=archived");
    await screen.findByText(noGoalsFiltered.description);

    await userEvent.click(screen.getByRole("button", { name: catalogCopy.create }));

    expect(
      await screen.findByRole("dialog", { name: messages.goals.picker.title }),
    ).toBeInTheDocument();
  });

  it("returns focus to the header create button when the picker over an empty archive closes", async () => {
    renderCatalog("status=archived");
    await screen.findByText(noGoalsFiltered.description);
    await userEvent.click(screen.getByRole("button", { name: catalogCopy.create }));
    await screen.findByRole("dialog", { name: messages.goals.picker.title });

    await userEvent.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.getByRole("button", { name: catalogCopy.create })).toHaveFocus(),
    );
  });

  it("shows the first-goal art for an empty archive in an account without goals", async () => {
    renderCatalog("status=archived");

    await screen.findByText(noGoalsFiltered.description);
    expect(screen.getByRole("presentation")).toHaveAttribute(
      "src",
      expect.stringContaining(EMPTY_ILLUSTRATION.firstGoal),
    );
  });

  it("drops the status from the URL and leads to the first goal", async () => {
    const events: UrlUpdateEvent[] = [];
    renderCatalog("status=archived", events);
    await screen.findByText(noGoalsFiltered.description);

    await userEvent.click(screen.getByRole("button", { name: filteredEmpty.showAll }));

    expect(await screen.findByRole("heading", { name: empty.title })).toBeInTheDocument();
    await waitFor(() => expect(events.at(-1)?.searchParams.has("status")).toBe(false));
  });

  it("moves the focus to the goal list heading after showing all goals", async () => {
    renderCatalog("status=archived");
    await screen.findByText(noGoalsFiltered.description);

    await userEvent.click(screen.getByRole("button", { name: filteredEmpty.showAll }));

    expect(await screen.findByRole("heading", { name: empty.title })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: catalogCopy.listHeading })).toHaveFocus();
  });

  it("keeps the chips and the reset when goals exist outside the archive", async () => {
    respondToPresence = () => jsonResponse(catalogPage([FIRST_GOAL]));

    renderCatalog("status=archived");

    expect(await screen.findByText(filteredEmpty.description)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: archivedTitle })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: filters.archived })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: filteredEmpty.showAll })).toBeInTheDocument();
  });

  it("lists an archived goal under the archive filter", async () => {
    respondToCatalog = () =>
      jsonResponse(
        catalogPage([
          makeReadingGoalListItem({
            archivedAt: "2026-10-01T09:00:00.000Z",
            daysLeft: null,
            id: "goal-3",
            name: archivedGoalName,
            pace: null,
            result: null,
            status: "archived",
          }),
        ]),
      );

    renderCatalog("status=archived");

    expect(await screen.findByRole("link", { name: archivedGoalName })).toBeInTheDocument();
  });
});

describe("GoalsCatalog controls while loading", () => {
  it("keeps the status chips usable while the goals of a newly picked status load", async () => {
    const answer = fetchMock.getMockImplementation();
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) =>
      new URL(String(input), "http://localhost").searchParams.get("status") === "expired"
        ? new Promise<Response>(() => undefined)
        : answer?.(input, init),
    );
    renderCatalog();
    await screen.findByRole("link", { name: "Осінній марафон" });

    await userEvent.click(screen.getByRole("radio", { name: catalogCopy.filters.expired }));

    const previousGoals = await screen.findByRole("generic", { busy: true });
    expect(within(previousGoals).getByText("Осінній марафон")).toBeInTheDocument();
    expect(previousGoals).toHaveAttribute("inert");
    expect(screen.getByText(collectionCopy.results.updating)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("radio", { name: catalogCopy.filters.active }));

    await waitFor(() =>
      expect(catalogPageRequests().at(-1)?.searchParams.get("status")).toBe("active"),
    );
  });
});

describe("GoalsCatalog narrow-screen sort", () => {
  it("opens the sort sheet from the sort button with the current order picked", async () => {
    renderCatalog();
    await screen.findByRole("link", { name: "Осінній марафон" });

    await userEvent.click(
      screen.getByRole("button", { name: new RegExp(`^${catalogCopy.sort.label}: `) }),
    );

    const sheet = await screen.findByRole("dialog", { name: collectionCopy.sort.sheetTitle });
    expect(within(sheet).getByRole("radio", { name: catalogCopy.sort.created_desc })).toBeChecked();
  });
});

describe("GoalsCatalog source list", () => {
  const SOURCE = { id: "list-1", name: "Книги на осінь" };

  function serveGoalWithSource(sourceListState: ReadingGoalListItem["sourceListState"]) {
    respondToCatalog = () =>
      jsonResponse(
        catalogPage([
          makeReadingGoalListItem({ list: SOURCE, name: "Літні класики", sourceListState }),
        ]),
      );
  }

  it("links an active source list to the list page", async () => {
    serveGoalWithSource("active");

    renderCatalog();

    await screen.findByRole("link", { name: "Літні класики" });
    expect(screen.getByRole("link", { name: SOURCE.name })).toHaveAttribute(
      "href",
      "/lists/list-1",
    );
  });

  it("sends a trashed source list to the lists in the trash", async () => {
    serveGoalWithSource("trashed");

    renderCatalog();

    await screen.findByRole("link", { name: "Літні класики" });
    expect(screen.getByRole("link", { name: "Вихідний список у кошику" })).toHaveAttribute(
      "href",
      "/trash?type=book_list",
    );
    expect(screen.queryByRole("link", { name: SOURCE.name })).not.toBeInTheDocument();
  });

  it("says the source list was deleted and links nowhere when it is missing", async () => {
    serveGoalWithSource("missing");

    renderCatalog();

    await screen.findByRole("link", { name: "Літні класики" });
    expect(screen.getByText("Вихідний список видалено")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: SOURCE.name })).not.toBeInTheDocument();
    expect(screen.queryByText(SOURCE.name)).not.toBeInTheDocument();
  });

  it.each(["unavailable", undefined] as const)(
    "names the source list without a link when its state is %s",
    async (sourceListState) => {
      serveGoalWithSource(sourceListState);

      renderCatalog();

      await screen.findByRole("link", { name: "Літні класики" });
      expect(screen.getByText(SOURCE.name)).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: SOURCE.name })).not.toBeInTheDocument();
      expect(
        screen.queryByRole("link", { name: "Вихідний список у кошику" }),
      ).not.toBeInTheDocument();
    },
  );
});
