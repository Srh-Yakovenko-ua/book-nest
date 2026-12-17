import "@testing-library/jest-dom/vitest";

import type { CharacterRelationshipListItemView } from "@app/shared";
import type { OnUrlUpdateFunction, UrlUpdateEvent } from "nuqs/adapters/testing";
import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import {
  mockIntersectionObserver,
  renderWithProviders,
  screen,
  userEvent,
  waitFor,
  within,
} from "@/test-utils";

import type { RelationshipScope } from "../model/relationship-scope";

import {
  makeNumberedRelationshipItem,
  makeRelationshipGroupsPage,
  makeRelationshipPage,
  RELATIONSHIP_FIXTURE,
} from "../model/relationships.fixtures";
import { RelationshipList } from "./relationship-list";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

type EmptyScope = NonNullable<ComponentProps<typeof RelationshipList>["emptyScope"]>;

type ListRender = {
  emptyScope?: EmptyScope;
  onCreate?: () => void;
  onUrlUpdate?: OnUrlUpdateFunction;
  scope?: RelationshipScope;
  search?: string;
};

type ListReply = (url: URL) => Promise<Response>;

const copy = messages.relationships;
const collectionCopy = messages.common.collection;
const filtersCopy = messages.common.filters;

const translateResults = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships",
});

const LIST_PATHS = {
  flat: "/api/character-relationships",
  groups: "/api/character-relationships/groups",
} as const;

const SCOPES = {
  book: { bookId: RELATIONSHIP_FIXTURE.book.id, kind: "book" },
  character: {
    characterId: RELATIONSHIP_FIXTURE.geralt.id,
    contextBookId: null,
    kind: "character",
  },
  series: {
    contextBookId: RELATIONSHIP_FIXTURE.book.id,
    kind: "series",
    seriesId: "5a5a5a5a-0000-4000-8000-000000000003",
  },
} as const satisfies Record<RelationshipScope["kind"], RelationshipScope>;

const ITEMS = {
  first: makeNumberedRelationshipItem(1),
  second: makeNumberedRelationshipItem(2),
  third: makeNumberedRelationshipItem(3),
} as const;

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
const openDetails = vi.fn<(relationshipId: string) => void>();
const viewport = mockIntersectionObserver();

let respondToGroups: ListReply;
let respondToList: ListReply;

function deferredResponse() {
  let release: (response: Response) => void = () => undefined;
  const promise = new Promise<Response>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

async function findEmptyState(title: string): Promise<HTMLElement> {
  const container = (await screen.findByRole("heading", { name: title })).parentElement;
  if (container === null) throw new Error(`no empty state for ${title}`);
  return container;
}

function json(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve(jsonResponse(body, status));
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function lastUrl(events: UrlUpdateEvent[]): URLSearchParams {
  const event = events.at(-1);
  if (event === undefined) throw new Error("no url update");
  return event.searchParams;
}

function listRequests(): URL[] {
  return fetchMock.mock.calls
    .map(([input]) => new URL(String(input), "http://localhost"))
    .filter((url) => url.pathname === LIST_PATHS.flat);
}

function openLabel(item: CharacterRelationshipListItemView): string {
  return copy.card.open
    .replace("{source}", item.relationship.source.name)
    .replace("{target}", item.relationship.target.name);
}

function pageNumberOf(url: URL): number {
  return Number(url.searchParams.get("pageNumber"));
}

function renderList({
  emptyScope,
  onCreate,
  onUrlUpdate,
  scope = SCOPES.book,
  search = "",
}: ListRender = {}) {
  return renderWithProviders(
    <NuqsTestingAdapter hasMemory onUrlUpdate={onUrlUpdate} searchParams={search}>
      <RelationshipList
        emptyScope={emptyScope}
        onCreate={onCreate}
        onOpen={openDetails}
        scope={scope}
      />
    </NuqsTestingAdapter>,
  );
}

function twoPages(
  firstPage: CharacterRelationshipListItemView[],
  secondPage: CharacterRelationshipListItemView[],
): ListReply {
  return (url) => {
    const page = pageNumberOf(url);
    return json(
      makeRelationshipPage(page === 1 ? firstPage : secondPage, {
        page,
        pagesCount: 2,
        totalCount: firstPage.length + secondPage.length,
      }),
    );
  };
}

beforeEach(() => {
  respondToGroups = () =>
    json(
      makeRelationshipGroupsPage([
        { counterpart: ITEMS.first.relationship.target, relationships: [ITEMS.first] },
      ]),
    );
  respondToList = () => json(makeRelationshipPage([ITEMS.first]));

  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const method = String(init?.method ?? "GET").toUpperCase();
    if (method === "GET" && url.pathname === LIST_PATHS.flat) {
      return respondToList(url);
    }
    if (method === "GET" && url.pathname === LIST_PATHS.groups) {
      return respondToGroups(url);
    }
    return Promise.reject(new Error(`unexpected ${method} ${url.pathname}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("RelationshipList loading", () => {
  it("shows the loading status and no card or empty state until the first page arrives", async () => {
    const firstPage = deferredResponse();
    respondToList = () => firstPage.promise;

    renderList();

    expect(screen.getByText(collectionCopy.results.loading)).toBeInTheDocument();
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: copy.list.empty.book.title }),
    ).not.toBeInTheDocument();

    firstPage.release(jsonResponse(makeRelationshipPage([ITEMS.first, ITEMS.second])));

    expect(await screen.findAllByRole("article")).toHaveLength(2);
    expect(screen.queryByText(collectionCopy.results.loading)).not.toBeInTheDocument();
  });

  it("announces the loaded relationships out of the server total of the criteria", async () => {
    respondToList = () =>
      json(
        makeRelationshipPage(
          Array.from({ length: 20 }, (_, index) => makeNumberedRelationshipItem(index + 1)),
          { pagesCount: 3, totalCount: 41 },
        ),
      );

    const partial = translateResults("results.relationships.partial", { loaded: 20, total: 41 });

    renderList();

    expect(await screen.findByText(partial)).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(20);
  });
});

function scopeEmptyTitle(kind: RelationshipScope["kind"]) {
  return kind === "character" ? copy.list.empty.readingScope.title : copy.list.empty[kind].title;
}

describe("RelationshipList empty states", () => {
  it.each(Object.values(SCOPES))(
    "describes an empty $kind scope in its own words",
    async (scope) => {
      respondToGroups = () => json(makeRelationshipGroupsPage([]));
      respondToList = () => json(makeRelationshipPage([]));

      renderList({ scope });

      const empty = await findEmptyState(scopeEmptyTitle(scope.kind));
      expect(within(empty).getByText(copy.list.empty[scope.kind].description)).toBeInTheDocument();
      expect(
        screen.queryByRole("textbox", { name: copy.toolbar.searchLabel }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("heading", { name: copy.list.noResults.title }),
      ).not.toBeInTheDocument();
    },
  );

  it.each(Object.values(SCOPES))(
    "greets an empty $kind scope with the guided-start art",
    async (scope) => {
      respondToGroups = () => json(makeRelationshipGroupsPage([]));
      respondToList = () => json(makeRelationshipPage([]));

      renderList({ scope });

      await screen.findByRole("heading", { name: scopeEmptyTitle(scope.kind) });
      expect(screen.getByRole("presentation")).toHaveAttribute(
        "src",
        expect.stringContaining("person-guided-start.png"),
      );
    },
  );

  it("offers to add the first relationship when the page can create one", async () => {
    const onCreate = vi.fn<() => void>();
    respondToList = () => json(makeRelationshipPage([]));

    renderList({ onCreate });

    const empty = await findEmptyState(copy.list.empty.book.title);
    await userEvent.click(within(empty).getByRole("button", { name: copy.list.empty.create }));

    expect(onCreate).toHaveBeenCalledOnce();
  });

  it("offers no create button when the page cannot create", async () => {
    respondToList = () => json(makeRelationshipPage([]));

    renderList();

    const empty = await findEmptyState(copy.list.empty.book.title);
    expect(within(empty).queryByRole("button")).not.toBeInTheDocument();
  });

  it("tells that nothing matches the criteria and resets them but the sort and the page params", async () => {
    const events: UrlUpdateEvent[] = [];
    respondToList = () => json(makeRelationshipPage([]));

    renderList({
      onUrlUpdate: (event) => events.push(event),
      search: "?tab=relationships&relCat=family&relQ=Любисток&relSort=newest",
    });

    const empty = await findEmptyState(copy.list.noResults.title);
    expect(
      screen.queryByRole("heading", { name: copy.list.empty.book.title }),
    ).not.toBeInTheDocument();

    await userEvent.click(within(empty).getByRole("button", { name: filtersCopy.clearAll }));

    await waitFor(() =>
      expect(Object.fromEntries(lastUrl(events))).toEqual({
        relSort: "newest",
        tab: "relationships",
      }),
    );
  });
});

describe("RelationshipList no-results action", () => {
  const NO_RESULTS_SCOPES = [
    {
      mixedTitle: copy.list.noResults.title,
      scope: SCOPES.book,
      searchTitle: copy.list.noResults.title,
    },
    {
      mixedTitle: copy.groups.noResults.searchAndFilters.title,
      scope: SCOPES.character,
      searchTitle: copy.groups.noResults.search.title,
    },
  ];

  const FIRST_GROUP = {
    counterpart: ITEMS.first.relationship.target,
    relationships: [ITEMS.first],
  };

  beforeEach(() => {
    respondToGroups = (url) =>
      json(makeRelationshipGroupsPage(url.searchParams.has("q") ? [] : [FIRST_GROUP]));
    respondToList = (url) =>
      json(makeRelationshipPage(url.searchParams.has("q") ? [] : [ITEMS.first]));
  });

  it.each(NO_RESULTS_SCOPES)(
    "clears only the search of a $scope.kind list when the search alone finds nothing",
    async ({ scope, searchTitle }) => {
      const events: UrlUpdateEvent[] = [];
      renderList({
        onUrlUpdate: (event) => events.push(event),
        scope,
        search: "?tab=relationships&relQ=Любисток&relSort=newest",
      });

      const empty = within(await findEmptyState(searchTitle));
      expect(empty.queryByRole("button", { name: filtersCopy.clearAll })).not.toBeInTheDocument();

      await userEvent.click(empty.getByRole("button", { name: collectionCopy.search.clear }));

      await waitFor(() =>
        expect(Object.fromEntries(lastUrl(events))).toEqual({
          relSort: "newest",
          tab: "relationships",
        }),
      );
      const search = screen.getByRole("textbox", { name: copy.toolbar.searchLabel });
      await waitFor(() => expect(search).toHaveValue(""));
      expect(search).toHaveFocus();
    },
  );

  it.each(NO_RESULTS_SCOPES)(
    "resets the search and the categories of a $scope.kind list together and keeps the sort",
    async ({ mixedTitle, scope }) => {
      const events: UrlUpdateEvent[] = [];
      renderList({
        onUrlUpdate: (event) => events.push(event),
        scope,
        search: "?tab=relationships&relQ=Любисток&relCat=family,romantic&relSort=newest",
      });

      const empty = within(await findEmptyState(mixedTitle));
      expect(
        empty.queryByRole("button", { name: collectionCopy.search.clear }),
      ).not.toBeInTheDocument();

      await userEvent.click(empty.getByRole("button", { name: filtersCopy.clearAll }));

      await waitFor(() =>
        expect(Object.fromEntries(lastUrl(events))).toEqual({
          relSort: "newest",
          tab: "relationships",
        }),
      );
    },
  );
});

describe("RelationshipList empty scope replacement", () => {
  const replacement = messages.characters.empty;

  function customScope(onPrimary: () => void): EmptyScope {
    return {
      kind: "custom",
      onPrimary,
      state: {
        desc: replacement.description,
        illu: "empty-characters",
        primary: { icon: "plus", label: replacement.add },
        title: replacement.title,
      },
    };
  }

  it("shows the custom state of the page in place of its own empty state", async () => {
    const onPrimary = vi.fn<() => void>();
    respondToList = () => json(makeRelationshipPage([]));

    renderList({ emptyScope: customScope(onPrimary) });

    const empty = await findEmptyState(replacement.title);
    expect(
      screen.queryByRole("heading", { name: copy.list.empty.book.title }),
    ).not.toBeInTheDocument();

    await userEvent.click(within(empty).getByRole("button", { name: replacement.add }));

    expect(onPrimary).toHaveBeenCalledOnce();
  });

  it("offers the retry of the page when the page cannot tell why the list is empty", async () => {
    const onRetry = vi.fn<() => void>();
    respondToList = () => json(makeRelationshipPage([]));

    renderList({ emptyScope: { kind: "error", onRetry } });

    const alert = await screen.findByRole("alert");
    expect(
      screen.queryByRole("heading", { name: copy.list.empty.book.title }),
    ).not.toBeInTheDocument();

    await userEvent.click(within(alert).getByRole("button", { name: copy.list.error.retry }));

    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("keeps the loading status for an empty list while the page is still deciding", async () => {
    respondToList = () => json(makeRelationshipPage([]));

    const { queryClient } = renderList({ emptyScope: { kind: "loading" } });
    await waitFor(() => expect(listRequests()).toHaveLength(1));
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));

    expect(await screen.findByText(collectionCopy.results.loading)).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: copy.list.empty.book.title }),
    ).not.toBeInTheDocument();
  });

  it("still lists the recorded relationships", async () => {
    renderList({ emptyScope: customScope(vi.fn<() => void>()) });

    expect(await screen.findByRole("button", { name: openLabel(ITEMS.first) })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: replacement.title })).not.toBeInTheDocument();
  });
});

describe("RelationshipList errors", () => {
  it("offers a retry when the first page fails and shows the cards it brings back", async () => {
    respondToList = () => json({ message: "boom" }, 500);

    renderList();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(copy.list.error.title);
    respondToList = () => json(makeRelationshipPage([ITEMS.first]));

    await userEvent.click(within(alert).getByRole("button", { name: copy.list.error.retry }));

    expect(await screen.findByRole("button", { name: openLabel(ITEMS.first) })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps the first page when the next page fails and retries only that page", async () => {
    let failSecondPage = true;
    const pages = twoPages([ITEMS.first], [ITEMS.second]);
    respondToList = (url) => {
      if (pageNumberOf(url) === 2 && failSecondPage) {
        failSecondPage = false;
        return json({ message: "boom" }, 500);
      }
      return pages(url);
    };

    renderList();

    await screen.findByRole("button", { name: openLabel(ITEMS.first) });
    viewport.enterViewport();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(copy.list.loadMoreError);
    expect(screen.getByRole("button", { name: openLabel(ITEMS.first) })).toBeInTheDocument();

    await userEvent.click(within(alert).getByRole("button", { name: messages.common.retry }));

    expect(
      await screen.findByRole("button", { name: openLabel(ITEMS.second) }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: openLabel(ITEMS.first) })).toBeInTheDocument();
    expect(listRequests().map(pageNumberOf)).toEqual([1, 2, 2]);
  });
});

describe("RelationshipList pages", () => {
  it("renders a relationship returned on two pages once", async () => {
    respondToList = twoPages([ITEMS.first, ITEMS.second], [ITEMS.second, ITEMS.third]);

    renderList();

    await screen.findByRole("button", { name: openLabel(ITEMS.first) });
    viewport.enterViewport();

    expect(await screen.findByRole("button", { name: openLabel(ITEMS.third) })).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(3);
    expect(screen.getAllByRole("button", { name: openLabel(ITEMS.second) })).toHaveLength(1);
  });

  it("starts again from page 1 and drops the loaded pages when the criteria change", async () => {
    const pages = twoPages([ITEMS.first], [ITEMS.second]);
    respondToList = (url) =>
      url.searchParams.has("categories") ? json(makeRelationshipPage([ITEMS.third])) : pages(url);

    renderList();

    await screen.findByRole("button", { name: openLabel(ITEMS.first) });
    viewport.enterViewport();
    await screen.findByRole("button", { name: openLabel(ITEMS.second) });

    const categories = within(screen.getByRole("toolbar", { name: copy.toolbar.categoriesLabel }));
    await userEvent.click(categories.getByRole("button", { name: copy.categories.family }));

    expect(await screen.findByRole("button", { name: openLabel(ITEMS.third) })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: openLabel(ITEMS.second) })).not.toBeInTheDocument();
    expect(
      listRequests()
        .filter((url) => url.searchParams.getAll("categories").includes("family"))
        .map(pageNumberOf),
    ).toEqual([1]);
  });
});

describe("RelationshipList details", () => {
  it("hands the opened card's relationship id to the page and leaves the rel keys alone", async () => {
    const events: UrlUpdateEvent[] = [];
    respondToList = () => json(makeRelationshipPage([ITEMS.first, ITEMS.second]));
    renderList({ onUrlUpdate: (event) => events.push(event), search: "?relQ=Персонаж" });

    await userEvent.click(await screen.findByRole("button", { name: openLabel(ITEMS.second) }));

    expect(openDetails).toHaveBeenCalledExactlyOnceWith(ITEMS.second.relationship.id);
    expect(events).toEqual([]);
  });
});
