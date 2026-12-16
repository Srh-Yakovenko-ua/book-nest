import "@testing-library/jest-dom/vitest";

import type { Nullable } from "@app/shared";
import type { OnUrlUpdateFunction, UrlUpdateEvent } from "nuqs/adapters/testing";
import type { ReactNode } from "react";

import { createTranslator } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { RelationshipBookOption } from "../model/relationship-adapter";
import type { RelationshipScope } from "../model/relationship-scope";

import {
  makeRelationshipGroupsPage,
  makeRelationshipListItem,
  makeRelationshipPage,
  RELATIONSHIP_FIXTURE,
} from "../model/relationships.fixtures";
import { RelationshipList } from "./relationship-list";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

type ListRender = {
  bookOptions?: readonly RelationshipBookOption[];
  onUrlUpdate?: OnUrlUpdateFunction;
  scope?: RelationshipScope;
  search?: string;
};

type ScopeCase = {
  expectedBookId: Nullable<string>;
  name: string;
  scope: RelationshipScope;
};

const copy = messages.relationships;
const filtersCopy = messages.common.filters;
const sortCopy = messages.common.collection.sort;

const translateFilters = createTranslator({
  locale: "uk",
  messages,
  namespace: "common.filters",
});

const BOOK_ID = RELATIONSHIP_FIXTURE.book.id;
const FILTERED_BOOK_ID = "7b7b7b7b-0000-4000-8000-000000000004";
const CHARACTER_ID = RELATIONSHIP_FIXTURE.geralt.id;

const LIST_PATHS = {
  flat: "/api/character-relationships",
  groups: "/api/character-relationships/groups",
} as const;

const SCOPES = {
  book: { bookId: BOOK_ID, kind: "book" },
  characterGlobal: { characterId: CHARACTER_ID, contextBookId: null, kind: "character" },
  characterInBook: { characterId: CHARACTER_ID, contextBookId: BOOK_ID, kind: "character" },
  series: {
    contextBookId: BOOK_ID,
    kind: "series",
    seriesId: "5a5a5a5a-0000-4000-8000-000000000003",
  },
} as const satisfies Record<string, RelationshipScope>;

const BOOK_OPTIONS: readonly RelationshipBookOption[] = [
  { id: FILTERED_BOOK_ID, title: "Меч призначення" },
];

const SEARCH_HINT = copy.toolbar.searchTooShort.replace("{min}", "2");

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

function categoryChip(name: string): HTMLElement {
  return within(screen.getByRole("toolbar", { name: copy.toolbar.categoriesLabel })).getByRole(
    "button",
    { name },
  );
}

function json(body: unknown): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    }),
  );
}

function lastListRequest(): URLSearchParams {
  const request = listRequests().at(-1);
  if (request === undefined) throw new Error("no relationship list request");
  return request.searchParams;
}

function lastUrl(events: UrlUpdateEvent[]): URLSearchParams {
  const event = events.at(-1);
  if (event === undefined) throw new Error("no url update");
  return event.searchParams;
}

function listRequests(): URL[] {
  return fetchMock.mock.calls
    .map(([input]) => new URL(String(input), "http://localhost"))
    .filter((url) => url.pathname === LIST_PATHS.flat || url.pathname === LIST_PATHS.groups);
}

async function openFilters(): Promise<HTMLElement> {
  await userEvent.click(screen.getByRole("button", { name: filtersCopy.trigger }));
  return screen.findByRole("dialog", { name: filtersCopy.title });
}

function renderList({
  bookOptions,
  onUrlUpdate,
  scope = SCOPES.book,
  search = "",
}: ListRender = {}) {
  return renderWithProviders(
    <NuqsTestingAdapter hasMemory onUrlUpdate={onUrlUpdate} searchParams={search}>
      <RelationshipList bookOptions={bookOptions} onOpen={vi.fn()} scope={scope} />
    </NuqsTestingAdapter>,
  );
}

async function waitForFirstRequest() {
  await waitFor(() => expect(listRequests()).toHaveLength(1));
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const method = String(init?.method ?? "GET").toUpperCase();
    if (method === "GET" && url.pathname === LIST_PATHS.flat) {
      return json(makeRelationshipPage([makeRelationshipListItem()]));
    }
    if (method === "GET" && url.pathname === LIST_PATHS.groups) {
      const item = makeRelationshipListItem();
      return json(
        makeRelationshipGroupsPage([
          { counterpart: item.relationship.target, relationships: [item] },
        ]),
      );
    }
    return Promise.reject(new Error(`unexpected ${method} ${url.pathname}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("RelationshipList URL criteria", () => {
  it("requests the criteria named by the rel keys of the URL", async () => {
    renderList({
      search:
        "?relQ=Цірі&relCat=family,romantic&relType=guardian_of&relStatus=active,ended&relCanon=true&relSort=newest",
    });

    await waitForFirstRequest();
    const request = lastListRequest();
    expect(request.get("q")).toBe("Цірі");
    expect(request.getAll("categories")).toEqual(["family", "romantic"]);
    expect(request.getAll("relationshipTypes")).toEqual(["guardian_of"]);
    expect(request.getAll("statuses")).toEqual(["active", "ended"]);
    expect(request.get("isCanonical")).toBe("true");
    expect(request.get("sort")).toBe("newest");
  });

  it("ignores an old relIntensity key in the request and in the active filter count", async () => {
    renderList({ search: "?relIntensity=high" });

    await waitForFirstRequest();
    expect(lastListRequest().has("intensities")).toBe(false);
    expect(screen.getByRole("button", { name: filtersCopy.trigger })).toBeInTheDocument();
  });

  it("counts two types and a status as two active filters on the filters button", async () => {
    renderList({ search: "?relType=ally_of,friend_of&relStatus=ended" });

    await waitForFirstRequest();
    expect(
      screen.getByRole("button", { name: translateFilters("triggerCount", { count: 2 }) }),
    ).toBeInTheDocument();
  });

  it("ignores rel values it does not know and falls back to the defaults", async () => {
    renderList({
      search:
        "?relCat=family,dragons&relType=dragon_rider_of&relStatus=dead&relIntensity=extreme&relCanon=maybe&relSort=sideways",
    });

    await waitForFirstRequest();
    const request = lastListRequest();
    expect(request.getAll("categories")).toEqual(["family"]);
    expect(request.has("relationshipTypes")).toBe(false);
    expect(request.has("statuses")).toBe(false);
    expect(request.has("intensities")).toBe(false);
    expect(request.has("isCanonical")).toBe(false);
    expect(request.get("sort")).toBe("name_asc");
  });

  it("writes a toggled category and drops the key once it is untoggled", async () => {
    const events: UrlUpdateEvent[] = [];
    renderList({ onUrlUpdate: (event) => events.push(event) });
    await waitForFirstRequest();

    await userEvent.click(categoryChip(copy.categories.family));

    await waitFor(() => expect(lastUrl(events).get("relCat")).toBe("family"));
    expect(Array.from(lastUrl(events).keys())).toEqual(["relCat"]);

    await userEvent.click(categoryChip(copy.categories.family));

    await waitFor(() => expect(lastUrl(events).has("relCat")).toBe(false));
    expect(Array.from(lastUrl(events).keys())).toEqual([]);
  });

  it("keeps several chosen categories together under the one relCat key", async () => {
    const events: UrlUpdateEvent[] = [];
    renderList({ onUrlUpdate: (event) => events.push(event) });
    await waitForFirstRequest();

    await userEvent.click(categoryChip(copy.categories.family));
    await userEvent.click(categoryChip(copy.categories.romantic));

    await waitFor(() => expect(lastUrl(events).get("relCat")).toBe("family,romantic"));
    expect(Array.from(lastUrl(events).keys())).toEqual(["relCat"]);
    expect(categoryChip(copy.categories.family)).toHaveAttribute("aria-pressed", "true");
    expect(categoryChip(copy.categories.romantic)).toHaveAttribute("aria-pressed", "true");
    await waitFor(() =>
      expect(lastListRequest().getAll("categories")).toEqual(["family", "romantic"]),
    );
  });

  it("writes a chosen sort and omits it again once the default is chosen", async () => {
    const events: UrlUpdateEvent[] = [];
    renderList({ onUrlUpdate: (event) => events.push(event) });
    await waitForFirstRequest();

    await userEvent.click(screen.getByRole("combobox", { name: sortCopy.label }));
    await userEvent.click(await screen.findByRole("option", { name: copy.sort.options.newest }));

    await waitFor(() => expect(lastUrl(events).get("relSort")).toBe("newest"));
    await waitFor(() => expect(lastListRequest().get("sort")).toBe("newest"));

    await userEvent.click(screen.getByRole("combobox", { name: sortCopy.label }));
    await userEvent.click(await screen.findByRole("option", { name: copy.sort.options.name_asc }));

    await waitFor(() => expect(lastUrl(events).has("relSort")).toBe(false));
  });

  it("names the chosen sort on the phone sort trigger", async () => {
    renderList({ search: "?relSort=newest" });
    await waitForFirstRequest();

    expect(
      screen.getByRole("button", { name: `${sortCopy.label}: ${copy.sort.options.newest}` }),
    ).toBeInTheDocument();
  });

  it("clears the search, the categories and the sheet filters and keeps the sort and the page's own params", async () => {
    const events: UrlUpdateEvent[] = [];
    renderList({
      onUrlUpdate: (event) => events.push(event),
      search: "?tab=relationships&relQ=Цірі&relCat=family&relSort=newest&relCanon=true",
    });
    await waitForFirstRequest();

    const activeFilters = screen.getByRole("group", { name: filtersCopy.activeLabel });
    await userEvent.click(
      within(activeFilters).getByRole("button", { name: filtersCopy.clearAll }),
    );

    await waitFor(() =>
      expect(Object.fromEntries(lastUrl(events))).toEqual({
        relSort: "newest",
        tab: "relationships",
      }),
    );
    await waitFor(() => expect(lastListRequest().has("isCanonical")).toBe(false));
    expect(lastListRequest().get("sort")).toBe("newest");
    expect(lastListRequest().has("q")).toBe(false);
    expect(lastListRequest().has("categories")).toBe(false);
  });

  it("offers a reset beside the results for two categories in a flat list and keeps the sort", async () => {
    const events: UrlUpdateEvent[] = [];
    renderList({
      onUrlUpdate: (event) => events.push(event),
      search: "?relCat=family,romantic&relSort=newest",
    });
    await waitForFirstRequest();
    expect(screen.queryByRole("group", { name: filtersCopy.activeLabel })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: filtersCopy.clearAll }));

    await waitFor(() => expect(Object.fromEntries(lastUrl(events))).toEqual({ relSort: "newest" }));
  });

  it("offers no reset for a single category in a flat list", async () => {
    renderList({ search: "?relCat=family" });
    await waitForFirstRequest();

    expect(categoryChip(copy.categories.family)).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("button", { name: filtersCopy.clearAll })).not.toBeInTheDocument();
  });

  it("applies the advanced filters chosen in the sheet", async () => {
    const events: UrlUpdateEvent[] = [];
    renderList({ onUrlUpdate: (event) => events.push(event) });
    await waitForFirstRequest();

    const sheet = within(await openFilters());
    const statuses = within(sheet.getByRole("group", { name: copy.filters.statuses }));
    await userEvent.click(
      within(statuses.getByRole("toolbar")).getByRole("button", { name: copy.statuses.ended }),
    );
    await userEvent.click(sheet.getByRole("radio", { name: copy.filters.canonical.nonCanonical }));
    await userEvent.click(sheet.getByRole("button", { name: filtersCopy.apply }));

    await waitFor(() => expect(lastUrl(events).get("relStatus")).toBe("ended"));
    expect(lastUrl(events).get("relCanon")).toBe("false");
    expect(Array.from(lastUrl(events).keys()).sort()).toEqual(["relCanon", "relStatus"]);
    await waitFor(() => expect(lastListRequest().getAll("statuses")).toEqual(["ended"]));
    expect(lastListRequest().get("isCanonical")).toBe("false");
  });
});

describe("RelationshipList book filter", () => {
  it.each<ScopeCase>([
    {
      expectedBookId: FILTERED_BOOK_ID,
      name: "applies the book of the URL in the global character view",
      scope: SCOPES.characterGlobal,
    },
    {
      expectedBookId: FILTERED_BOOK_ID,
      name: "applies the book of the URL for a character inside a book",
      scope: SCOPES.characterInBook,
    },
    {
      expectedBookId: null,
      name: "ignores the book of the URL in a book list",
      scope: SCOPES.book,
    },
    {
      expectedBookId: null,
      name: "ignores the book of the URL in a series list",
      scope: SCOPES.series,
    },
  ])("$name", async ({ expectedBookId, scope }) => {
    renderList({ scope, search: `?relBook=${FILTERED_BOOK_ID}` });

    await waitForFirstRequest();
    expect(lastListRequest().get("bookId")).toBe(expectedBookId);
  });

  it("sends the context book and the book of the URL together", async () => {
    renderList({ scope: SCOPES.characterInBook, search: `?relBook=${FILTERED_BOOK_ID}` });

    await waitForFirstRequest();
    expect(lastListRequest().get("contextBookId")).toBe(BOOK_ID);
    expect(lastListRequest().get("bookId")).toBe(FILTERED_BOOK_ID);
  });

  it("keeps a malformed book value in the request instead of widening the list", async () => {
    renderList({ scope: SCOPES.characterGlobal, search: "?relBook=book-2" });

    await waitForFirstRequest();
    expect(lastListRequest().get("bookId")).toBe("book-2");
  });

  it.each([
    { name: "in the global character view", scope: SCOPES.characterGlobal },
    { name: "for a character inside a book", scope: SCOPES.characterInBook },
  ])("offers no book in the filter panel $name", async ({ scope }) => {
    renderList({
      bookOptions: BOOK_OPTIONS,
      scope,
      search: `?relBook=${FILTERED_BOOK_ID}`,
    });
    await waitForFirstRequest();

    const sheet = within(await openFilters());

    expect(sheet.getByRole("group", { name: copy.filters.statuses })).toBeInTheDocument();
    expect(sheet.queryByRole("combobox", { name: /книг/iu })).not.toBeInTheDocument();
    expect(sheet.queryByText("Меч призначення")).not.toBeInTheDocument();
  });

  it.each([
    { expected: filtersCopy.trigger, name: "no number for the book alone", search: "" },
    {
      expected: translateFilters("triggerCount", { count: 1 }),
      name: "only the other filters",
      search: "&relCanon=true",
    },
  ])("shows $name on the filters button", async ({ expected, search }) => {
    renderList({
      bookOptions: BOOK_OPTIONS,
      scope: SCOPES.characterGlobal,
      search: `?relBook=${FILTERED_BOOK_ID}${search}`,
    });
    await waitForFirstRequest();

    expect(screen.getByRole("button", { name: expected })).toBeInTheDocument();
  });

  it("keeps the book of the URL when other filters are applied", async () => {
    const events: UrlUpdateEvent[] = [];
    renderList({
      bookOptions: BOOK_OPTIONS,
      onUrlUpdate: (event) => events.push(event),
      scope: SCOPES.characterGlobal,
      search: `?relBook=${FILTERED_BOOK_ID}`,
    });
    await waitForFirstRequest();

    const sheet = within(await openFilters());
    await userEvent.click(sheet.getByRole("radio", { name: copy.filters.canonical.canonical }));
    await userEvent.click(sheet.getByRole("button", { name: filtersCopy.apply }));

    await waitFor(() => expect(lastUrl(events).get("relCanon")).toBe("true"));
    expect(lastUrl(events).get("relBook")).toBe(FILTERED_BOOK_ID);
    await waitFor(() => expect(lastListRequest().get("isCanonical")).toBe("true"));
    expect(lastListRequest().get("bookId")).toBe(FILTERED_BOOK_ID);
  });

  it("clears the book of the URL when the filters are reset and applied", async () => {
    const events: UrlUpdateEvent[] = [];
    renderList({
      bookOptions: BOOK_OPTIONS,
      onUrlUpdate: (event) => events.push(event),
      scope: SCOPES.characterGlobal,
      search: `?tab=relationships&relBook=${FILTERED_BOOK_ID}`,
    });
    await waitForFirstRequest();

    const sheet = within(await openFilters());
    await userEvent.click(sheet.getByRole("button", { name: filtersCopy.reset }));
    await userEvent.click(sheet.getByRole("button", { name: filtersCopy.apply }));

    await waitFor(() => expect(Array.from(lastUrl(events).keys())).toEqual(["tab"]));
    await waitFor(() => expect(lastListRequest().has("bookId")).toBe(false));
  });
});

describe("RelationshipList search", () => {
  it("shows the hint and requests nothing new for a single character", async () => {
    renderList();
    await waitForFirstRequest();

    await userEvent.type(screen.getByRole("textbox", { name: copy.toolbar.searchLabel }), "Ц");

    expect(await screen.findByText(SEARCH_HINT)).toBeInTheDocument();
    expect(listRequests()).toHaveLength(1);
    expect(listRequests().some((url) => url.searchParams.has("q"))).toBe(false);
  });

  it("sends a search of two characters once its spaces are trimmed", async () => {
    renderList();
    await waitForFirstRequest();

    await userEvent.type(screen.getByRole("textbox", { name: copy.toolbar.searchLabel }), "  Ці  ");

    await waitFor(() => expect(lastListRequest().get("q")).toBe("Ці"));
    expect(screen.queryByText(SEARCH_HINT)).not.toBeInTheDocument();
  });

  it("collapses the inner spaces of a search taken from the URL", async () => {
    renderList({ search: "?relQ=%20Ці%20%20%20рі%20" });

    await waitForFirstRequest();
    expect(lastListRequest().get("q")).toBe("Ці рі");
  });

  it.each([
    { expected: "я".repeat(100), length: 100, name: "sends a search of 100 characters" },
    { expected: null, length: 101, name: "drops a search longer than 100 characters" },
  ])("$name", async ({ expected, length }) => {
    renderList({ search: `?relQ=${"я".repeat(length)}` });

    await waitForFirstRequest();
    expect(lastListRequest().get("q")).toBe(expected);
    expect(screen.queryByText(SEARCH_HINT)).not.toBeInTheDocument();
  });
});
