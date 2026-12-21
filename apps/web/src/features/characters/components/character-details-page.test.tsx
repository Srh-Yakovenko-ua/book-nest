import "@testing-library/jest-dom/vitest";
import type {
  BookNotesFacetsView,
  CharacterAggregateFactView,
  CharacterAppearanceBook,
  CharacterBookExploreSummaryView,
  CharacterDetailsView,
  CharacterFormView,
  MediaView,
} from "@app/shared";
import type { QueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { NuqsTestingAdapter, type OnUrlUpdateFunction } from "nuqs/adapters/testing";
import { act } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

import {
  makeCharacterPage,
  makeEditableRelationship,
  makeMaskedRelationshipEdge,
  makeRelationshipDetails,
  makeRelationshipEdge,
  makeRelationshipGroupsPage,
  makeRelationshipListItem,
  makeRelationshipPage,
  makeRelationshipParticipant,
  makeRosterCharacter,
  RELATIONSHIP_FIXTURE,
} from "@/features/character-relationships/model/relationships.fixtures";
import { makeBookNote } from "@/features/notes/model/notes.fixtures";
import messages from "@/messages/uk.json";
import {
  createTestQueryClient,
  renderWithProviders,
  screen,
  userEvent,
  waitFor,
  within,
} from "@/test-utils";

import { characterKeys } from "../api/character-keys";
import {
  makeBookCharacterSummary,
  makeBookCharacterView,
  makeCharacterBookExploreSummary,
  makeCharacterDetails,
  makeCharacterFact,
  makeRelationshipCategoryCounts,
  SPECIES_REFS,
} from "../model/characters.fixtures";
import { CharacterDetailsPage } from "./character-details-page";

const push = vi.fn();
const replace = vi.fn();
const router = { push, replace };
let pageSearch = new URLSearchParams();

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
  useRouter: () => router,
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => pageSearch,
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

const fetchMock = vi.fn();

const BOOK_CHARACTER_SUMMARY_PATH = /^\/api\/books\/[^/]+\/character-summary$/;

const STUBBED_ROUTES = {
  details: "/api/characters/char-1",
  exploreSummary: "/api/characters/char-1/explore-summary",
  facts: "/api/characters/char-1/facts",
  notes: "/api/notes/books",
  notesFacets: "/api/notes/books/facets",
  relationshipGroups: "/api/character-relationships/groups",
} as const;

const EMPTY_NOTES_FACETS: BookNotesFacetsView = {
  authors: [],
  books: [],
  categories: [],
  characters: [],
  customCategories: [],
  quickCounts: { all: 0, favorite: 0, no_spoiler: 0, pinned: 0, with_spoiler: 0 },
};

let respondToDetails: (url: string) => Response;
let respondToExploreSummary: () => Response;
let respondToFacts: (url: URL) => Response;
let respondToGroups: (url: URL) => Response;
let respondToNotes: (url: URL) => Response;

function aggregateFact(index: number, book: CharacterAppearanceBook): CharacterAggregateFactView {
  return {
    ...makeCharacterFact({ id: `fact-${index}`, title: `Факт ${index}` }),
    book: { id: book.id, title: book.title },
  };
}

function appearanceIn(book: CharacterAppearanceBook, overrides = {}) {
  return makeBookCharacterView({
    book,
    bookId: book.id,
    id: `appearance-${book.id}`,
    status: "active",
    ...overrides,
  });
}

function bookOf(
  id: string,
  title: string,
  series: CharacterAppearanceBook["series"] = null,
): CharacterAppearanceBook {
  return { cover: null, id, series, title };
}

function bookTitlesIn(container: HTMLElement, titles: readonly string[]): string[] {
  return within(container)
    .getAllByText((content) => titles.includes(content))
    .map((title) => title.textContent ?? "");
}

const firstBook = bookOf("book-1", "Останнє бажання");
const secondBook = bookOf("book-2", "Меч призначення");

function characterRequests(): URLSearchParams[] {
  return fetchMock.mock.calls
    .map(([input]) => String(input))
    .map((url) => new URL(url, "http://localhost"))
    .filter((url) => url.pathname === STUBBED_ROUTES.details)
    .map((url) => url.searchParams);
}

function containerOf(element: HTMLElement, selector: string): HTMLElement {
  const container = element.closest<HTMLElement>(selector);
  if (container === null) throw new Error(`no ${selector} around ${element.textContent ?? ""}`);
  return container;
}

function contextualRequests(): URLSearchParams[] {
  return characterRequests().filter((query) => query.has("contextBookId"));
}

function exploreSummaryOf(...books: CharacterBookExploreSummaryView[]): Response {
  return jsonResponse({ books, characterId: "char-1" });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function makeForm(index: number, overrides: Partial<CharacterFormView> = {}): CharacterFormView {
  return {
    characterId: "char-1",
    createdAt: "2026-01-01T00:00:00.000Z",
    description: null,
    formType: "transformation",
    id: `form-${index}`,
    isSpoiler: false,
    name: `Форма ${index}`,
    portrait: null,
    position: index,
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function overviewCard(title: string): HTMLElement {
  return containerOf(
    screen.getByRole("heading", { level: 2, name: title }),
    "section, [data-slot='card']",
  );
}

function pageAt(search: string) {
  return (
    <NuqsTestingAdapter hasMemory searchParams={search}>
      <CharacterDetailsPage characterId="char-1" />
    </NuqsTestingAdapter>
  );
}

function pageOf<T>(items: T[], totalCount = items.length) {
  return { items, page: 1, pagesCount: totalCount === 0 ? 0 : 1, pageSize: 20, totalCount };
}

function renderPage(search = "", options: Parameters<typeof renderWithProviders>[1] = {}) {
  pageSearch = new URLSearchParams(search);
  return renderWithProviders(pageAt(search), options);
}

function respondToFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = String(input);
  const requestUrl = new URL(url, "http://localhost");
  const method = (init?.method ?? "GET").toUpperCase();
  if (method === "PATCH" || method === "DELETE") {
    return Promise.resolve(jsonResponse(makeCharacterDetails()));
  }
  if (BOOK_CHARACTER_SUMMARY_PATH.test(requestUrl.pathname)) {
    return Promise.resolve(jsonResponse(makeBookCharacterSummary({ totalVisibleCharacters: 2 })));
  }
  switch (requestUrl.pathname) {
    case STUBBED_ROUTES.details:
      return Promise.resolve(respondToDetails(url));
    case STUBBED_ROUTES.exploreSummary:
      return Promise.resolve(respondToExploreSummary());
    case STUBBED_ROUTES.facts:
      return Promise.resolve(respondToFacts(requestUrl));
    case STUBBED_ROUTES.notes:
      return Promise.resolve(respondToNotes(requestUrl));
    case STUBBED_ROUTES.notesFacets:
      return Promise.resolve(jsonResponse(EMPTY_NOTES_FACETS));
    case STUBBED_ROUTES.relationshipGroups:
      return Promise.resolve(respondToGroups(requestUrl));
    default:
      return Promise.reject(new Error(`unexpected ${method} ${url}`));
  }
}

function respondWith(character: CharacterDetailsView) {
  respondToDetails = () => jsonResponse(character);
}

function showPageLoggingUrl(search: string): () => Record<string, string> {
  const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
  renderWithProviders(
    <NuqsTestingAdapter hasMemory onUrlUpdate={onUrlUpdate} searchParams={search}>
      <CharacterDetailsPage characterId="char-1" />
    </NuqsTestingAdapter>,
  );
  return () => Object.fromEntries(onUrlUpdate.mock.lastCall?.[0].searchParams ?? []);
}

function sidebar(): HTMLElement {
  return screen.getByRole("complementary", { name: "Довідка про персонажа" });
}

function sidebarBookTitles(
  titles: readonly string[],
  panelTitle = messages.characters.page.appearancesSection,
): string[] {
  return bookTitlesIn(
    containerOf(
      within(sidebar()).getByRole("heading", { level: 2, name: panelTitle }),
      "[data-slot='card']",
    ),
    titles,
  );
}

function stubWideLayout(): () => void {
  const clientWidth = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1200);
  return () => clientWidth.mockRestore();
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  pageSearch = new URLSearchParams();
  respondWith(makeCharacterDetails({ appearances: [appearanceIn(firstBook)] }));
  respondToExploreSummary = () =>
    exploreSummaryOf(
      ...[firstBook, secondBook].map(({ id }) => makeCharacterBookExploreSummary({ bookId: id })),
    );
  respondToFacts = () => jsonResponse(pageOf([]));
  respondToGroups = () => jsonResponse(makeRelationshipGroupsPage([]));
  respondToNotes = () => jsonResponse(pageOf([]));

  fetchMock.mockReset();
  fetchMock.mockImplementation(respondToFetch);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("CharacterDetailsPage legacy and canonical URLs", () => {
  function replacedTarget(): { path: string; query: Record<string, string> } {
    const target = new URL(String(replace.mock.lastCall?.[0]), "http://localhost");
    return { path: target.pathname, query: Object.fromEntries(target.searchParams) };
  }

  it.each<{ expected: Record<string, string>; search: string }>([
    { expected: { bookId: "book-1", tab: "books" }, search: "bookId=book-1" },
    { expected: { bookId: "book-1", tab: "books" }, search: "bookId=book-1&tab=overview" },
    { expected: { bookId: "book-1", tab: "books" }, search: "bookId=book-1&view=global" },
    { expected: { factBookId: "book-1", tab: "facts" }, search: "bookId=book-1&tab=facts" },
    {
      expected: { factBookId: "book-1", q: "меч", tab: "facts" },
      search: "bookId=book-1&tab=facts&q=меч",
    },
    {
      expected: { relContext: "book-1", tab: "relationships" },
      search: "bookId=book-1&tab=relationships",
    },
    {
      expected: { relContext: "book-1", relQ: "ціри", relSort: "newest", tab: "relationships" },
      search: "bookId=book-1&tab=relationships&relQ=ціри&relSort=newest",
    },
    {
      expected: { noteBook: "book-1", noteSort: "page", tab: "notes" },
      search: "bookId=book-1&tab=notes",
    },
    {
      expected: { noteBook: "book-1", noteSort: "newest", tab: "notes" },
      search: "bookId=book-1&tab=notes&noteSort=newest",
    },
    {
      expected: { noteBook: "book-1", noteSort: "page", tab: "notes" },
      search: "bookId=book-1&tab=notes&noteBook=book-2",
    },
    { expected: {}, search: "view=global" },
    { expected: { tab: "facts" }, search: "view=global&tab=facts" },
  ])("replaces the legacy $search with its canonical URL", async ({ expected, search }) => {
    renderPage(search);

    await waitFor(() => expect(replace).toHaveBeenCalledTimes(1));
    expect(replacedTarget()).toEqual({ path: "/characters/char-1", query: expected });
    expect(push).not.toHaveBeenCalled();
  });

  it.each([
    "",
    "tab=books&bookId=book-1",
    "tab=facts&factBookId=book-1",
    "tab=relationships&relContext=book-1",
    "tab=notes&noteBook=book-1&noteSort=page",
  ])("keeps the canonical URL %j without a replace", async (search) => {
    renderPage(search);

    expect(await screen.findByRole("heading", { level: 1, name: "Ґеральт" })).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("stays on the overview of a character with a single book and asks for no book", async () => {
    renderPage();

    expect(
      await screen.findByRole("tab", { name: messages.characters.facts.tabs.overview }),
    ).toHaveAttribute("aria-selected", "true");
    await screen.findByRole("heading", { level: 1, name: "Ґеральт" });
    expect(contextualRequests()).toHaveLength(0);
  });

  it("asks once for the global details, without a book context or a reading position", async () => {
    respondWith(
      makeCharacterDetails({ appearances: [appearanceIn(firstBook), appearanceIn(secondBook)] }),
    );
    renderPage();

    await screen.findByRole("heading", { level: 1, name: "Ґеральт" });

    expect(characterRequests().map((query) => Object.fromEntries(query))).toEqual([{}]);
  });

  it("offers a retry when the details fail and shows the character once it succeeds", async () => {
    let detailsStatus = 500;
    respondToDetails = () =>
      detailsStatus === 200
        ? jsonResponse(makeCharacterDetails({ appearances: [appearanceIn(firstBook)] }))
        : jsonResponse({ message: "boom" }, detailsStatus);
    renderPage();

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: messages.characters.page.loadErrorTitle,
      }),
    ).toBeInTheDocument();
    const retry = screen.getByRole("button", { name: messages.common.retry });
    detailsStatus = 200;
    await userEvent.click(retry);

    expect(await screen.findByRole("heading", { level: 1, name: "Ґеральт" })).toHaveFocus();
  });

  it("keeps the focus on the retry when a retried first load fails again", async () => {
    respondToDetails = () => jsonResponse({ message: "boom" }, 500);
    renderPage();
    await screen.findByRole("heading", { level: 1, name: messages.characters.page.loadErrorTitle });

    let answerRetry: () => void = () => undefined;
    const retryAnswered = new Promise<void>((resolve) => {
      answerRetry = resolve;
    });
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) =>
      new URL(String(input), "http://localhost").pathname === STUBBED_ROUTES.details
        ? retryAnswered.then(() => jsonResponse({ message: "boom" }, 500))
        : respondToFetch(input, init),
    );
    await userEvent.click(screen.getByRole("button", { name: messages.common.retry }));
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: messages.common.retry })).not.toBeInTheDocument(),
    );

    await act(async () => answerRetry());

    expect(await screen.findByRole("button", { name: messages.common.retry })).toHaveFocus();
  });

  it("leads back to the library even for a character with a single book", async () => {
    renderPage();

    expect(
      await screen.findByRole("link", { name: messages.characters.page.backToLibrary }),
    ).toHaveAttribute("href", "/my-library");
  });
});

describe("CharacterDetailsPage unavailable and refresh failures", () => {
  const states = messages.characters.page;
  let detailsStatus: number;

  async function refetchDetailsWith(status: number, queryClient: QueryClient) {
    detailsStatus = status;
    await act(() =>
      queryClient.invalidateQueries({ queryKey: characterKeys.detailsScope("char-1") }),
    );
  }

  beforeEach(() => {
    detailsStatus = 200;
    respondToDetails = () =>
      detailsStatus === 200
        ? jsonResponse(makeCharacterDetails({ appearances: [appearanceIn(firstBook)] }))
        : jsonResponse({ message: "boom" }, detailsStatus);
  });

  it.each([
    { status: 404, title: states.notFoundTitle },
    { status: 403, title: states.accessDeniedTitle },
  ])("leads back without a retry when the details answer $status", async ({ status, title }) => {
    detailsStatus = status;
    renderPage();

    expect(await screen.findByRole("heading", { level: 1, name: title })).toHaveFocus();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: messages.characters.states.retry }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: states.backToLibrary })).toHaveAttribute(
      "href",
      "/my-library",
    );
  });

  it("keeps the profile and the open tab and shows the refresh banner when a refetch fails", async () => {
    const { queryClient } = renderPage("tab=facts&factBookId=book-1");
    await screen.findByRole("heading", { level: 1, name: "Ґеральт" });

    await refetchDetailsWith(500, queryClient);

    expect(await screen.findByText(messages.common.refetchError)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Ґеральт" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { selected: true })).toHaveTextContent(
      messages.characters.facts.tabs.facts,
    );
    expect(screen.getByRole("button", { name: messages.common.retry })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: messages.characters.states.retry }),
    ).not.toBeInTheDocument();
  });

  it("drops the refresh banner once its retry succeeds", async () => {
    const { queryClient } = renderPage();
    await screen.findByRole("heading", { level: 1, name: "Ґеральт" });
    await refetchDetailsWith(500, queryClient);
    await screen.findByText(messages.common.refetchError);

    detailsStatus = 200;
    await userEvent.click(screen.getByRole("button", { name: messages.common.retry }));

    await waitFor(() =>
      expect(screen.queryByText(messages.common.refetchError)).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("heading", { level: 1, name: "Ґеральт" })).toBeInTheDocument();
  });

  it("M09 W33 leaves the character name out of the page once a refetch answers 404", async () => {
    const { queryClient } = renderPage();
    await screen.findByRole("heading", { level: 1, name: "Ґеральт" });

    await refetchDetailsWith(404, queryClient);

    expect(
      await screen.findByRole("heading", { level: 1, name: states.notFoundTitle }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Ґеральт/)).not.toBeInTheDocument();
  });

  it("replaces the cached profile with the not-found state when a refetch answers 404", async () => {
    const { queryClient } = renderPage();
    await screen.findByRole("heading", { level: 1, name: "Ґеральт" });

    await refetchDetailsWith(404, queryClient);

    const heading = await screen.findByRole("heading", { level: 1, name: states.notFoundTitle });
    expect(heading).toHaveFocus();
    expect(screen.queryByRole("heading", { name: "Ґеральт" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    expect(screen.queryByText(messages.common.refetchError)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: messages.common.retry })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: messages.characters.states.retry }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: states.backToLibrary })).toHaveAttribute(
      "href",
      "/my-library",
    );
  });
});

describe("CharacterDetailsPage appearances", () => {
  const booksTab = new RegExp(`^${messages.characters.facts.tabs.books}`, "u");
  const fiveBooks = [
    appearanceIn(bookOf("b-a", "Хрещення вогнем", { id: "s-w", name: "Відьмак", partNumber: 5 })),
    appearanceIn(bookOf("b-b", "Кров ельфів", { id: "s-w", name: "Відьмак", partNumber: 3 })),
    appearanceIn(bookOf("b-c", "Аарон")),
    appearanceIn(bookOf("b-d", "Без номера", { id: "s-a", name: "Аврора", partNumber: null })),
    appearanceIn(bookOf("b-e", "Перша", { id: "s-a", name: "Аврора", partNumber: 1 })),
  ];

  function requestedPaths(): string[] {
    return fetchMock.mock.calls.map(([url]) => new URL(String(url), "http://localhost").pathname);
  }

  beforeEach(stubWideLayout);

  it("uses the compact book data of the appearance instead of fetching each book", async () => {
    renderPage();

    await screen.findByRole("heading", { level: 1, name: "Ґеральт" });
    await waitFor(() => expect(requestedPaths()).toContain(STUBBED_ROUTES.facts));

    expect(requestedPaths().filter((pathname) => pathname.startsWith("/api/books/"))).toEqual([]);
  });

  it("orders the books by series, part number and title and shows the first four in the rail", async () => {
    respondWith(makeCharacterDetails({ appearances: fiveBooks }));
    renderPage();

    await screen.findByRole("heading", { level: 1, name: "Ґеральт" });

    expect(sidebarBookTitles(fiveBooks.map(({ book }) => book.title))).toEqual([
      "Перша",
      "Без номера",
      "Кров ельфів",
      "Хрещення вогнем",
    ]);
  });

  it("opens every book in the books tab from the show all button of the rail", async () => {
    respondWith(makeCharacterDetails({ appearances: fiveBooks }));
    const lastUrl = showPageLoggingUrl("");

    await screen.findByRole("heading", { level: 1, name: "Ґеральт" });
    await userEvent.click(within(sidebar()).getByRole("button", { name: "Показати всі 5 книг" }));

    const booksPanel = await screen.findByRole("tabpanel", { name: booksTab });
    expect(screen.getByRole("tab", { name: booksTab })).toHaveAttribute("aria-selected", "true");
    expect(lastUrl()).toEqual({ tab: "books" });
    expect(
      bookTitlesIn(
        booksPanel,
        fiveBooks.map(({ book }) => book.title),
      ),
    ).toEqual(["Перша", "Без номера", "Кров ельфів", "Хрещення вогнем", "Аарон"]);
  });

  it("pins the book open in the books tab at the top of the rail", async () => {
    const books = Array.from({ length: 7 }, (_, index) =>
      bookOf(`book-${index + 1}`, `Книга ${index + 1}`),
    );
    respondWith(makeCharacterDetails({ appearances: books.map((book) => appearanceIn(book)) }));
    renderPage("tab=books&bookId=book-7");

    await screen.findByRole("heading", { level: 1, name: "Ґеральт" });

    expect(within(sidebar()).getByText("Поточний контекст")).toBeInTheDocument();
    expect(
      sidebarBookTitles(
        books.map(({ title }) => title),
        messages.characters.page.hub.books.navigation.title,
      ),
    ).toEqual(["Книга 7", "Книга 1", "Книга 2", "Книга 3", "Книга 4"]);
    expect(
      within(sidebar()).getByRole("button", { current: true, name: /Книга 7/u }),
    ).toBeInTheDocument();
  });

  it("leaves the books out of the rail while the books tab lists them", async () => {
    respondWith(
      makeCharacterDetails({ appearances: [appearanceIn(firstBook), appearanceIn(secondBook)] }),
    );
    renderPage("tab=books");

    const booksPanel = await screen.findByRole("tabpanel", { name: booksTab });

    expect(
      await within(booksPanel).findByRole("button", { name: /Меч призначення/u }),
    ).toBeInTheDocument();
    expect(
      within(sidebar()).queryByRole("heading", {
        name: messages.characters.page.appearancesSection,
      }),
    ).not.toBeInTheDocument();
    expect(
      within(sidebar()).queryByRole("link", { name: /^Відкрити книгу:/u }),
    ).not.toBeInTheDocument();
  });

  it("marks no book as current outside the books tab and opens the book detail from a row", async () => {
    respondWith(
      makeCharacterDetails({ appearances: [appearanceIn(firstBook), appearanceIn(secondBook)] }),
    );
    const lastUrl = showPageLoggingUrl("");

    await screen.findByRole("heading", { level: 1, name: "Ґеральт" });
    expect(within(sidebar()).queryByRole("button", { current: true })).not.toBeInTheDocument();
    expect(
      within(sidebar()).getByRole("link", { name: "Відкрити книгу: Меч призначення" }),
    ).toHaveAttribute("href", "/books/book-2");

    await userEvent.click(within(sidebar()).getByRole("button", { name: /Меч призначення/u }));

    expect(await screen.findByRole("tab", { name: booksTab })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(lastUrl()).toEqual({ bookId: "book-2", tab: "books" });
  });
});

describe("CharacterDetailsPage hero", () => {
  function patchCall(): [string, RequestInit] | undefined {
    return fetchMock.mock.calls.find(
      ([, init]) => (init as RequestInit | undefined)?.method === "PATCH",
    ) as [string, RequestInit] | undefined;
  }

  it("toggles the favorite through the global update without a book", async () => {
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "Додати в улюблені" }));

    await waitFor(() => expect(patchCall()).toBeDefined());
    const [url, init] = patchCall() ?? ["", {}];
    expect(url).toMatch(/\/api\/characters\/char-1$/);
    expect(JSON.parse(String(init.body))).toEqual({ isFavorite: true });
  });

  it("offers only the global edit and the delete in the menu of a character with a single book", async () => {
    renderPage();
    const menu = await screen.findByRole("button", { name: "Дії з персонажем" });

    expect(screen.queryByRole("link", { name: "Редагувати" })).not.toBeInTheDocument();
    await userEvent.click(menu);

    expect(await screen.findByRole("menuitem", { name: "Редагувати" })).toHaveAttribute(
      "href",
      "/characters/char-1/edit",
    );
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      "Редагувати",
      "Видалити персонажа повністю",
    ]);
  });
});

describe("CharacterDetailsPage book overrides", () => {
  const attitude = messages.characters.page.hub.attitude;
  const booksTab = new RegExp(`^${messages.characters.facts.tabs.books}`, "u");
  const overriddenCharacter = makeCharacterDetails({
    appearances: [
      appearanceIn(firstBook, {
        attitude: "like",
        description: "Мандрує трактом",
        displayName: "Вовк із Рівії",
        speciesOverride: SPECIES_REFS.mutant,
      }),
    ],
    globalAttitude: "neutral",
    species: SPECIES_REFS.witcher,
  });

  it("keeps the book name, description, species and attitude out of the hero, rail and overview", async () => {
    respondWith(overriddenCharacter);
    renderPage();

    await screen.findByRole("heading", { level: 1, name: "Ґеральт" });

    for (const value of ["Вовк із Рівії", "Мандрує трактом", "Мутант"]) {
      expect(document.body).not.toHaveTextContent(value);
    }
    expect(screen.getByRole("combobox", { name: attitude.global })).toHaveTextContent("Нейтрально");
    expect(screen.queryByRole("combobox", { name: attitude.book })).not.toBeInTheDocument();
  });

  it("shows the book name, description, species and attitude in the book detail of the books tab", async () => {
    respondWith(overriddenCharacter);
    renderPage("tab=books&bookId=book-1");

    const booksPanel = within(await screen.findByRole("tabpanel", { name: booksTab }));

    expect(await booksPanel.findAllByText("Вовк із Рівії")).not.toHaveLength(0);
    expect(booksPanel.getAllByText("Мандрує трактом")).not.toHaveLength(0);
    expect(booksPanel.getAllByText("Мутант")).not.toHaveLength(0);
    expect(booksPanel.getByRole("combobox", { name: attitude.book })).toHaveTextContent(
      "Подобається",
    );
    expect(screen.getByRole("heading", { level: 1, name: "Ґеральт" })).toBeInTheDocument();
    expect(contextualRequests().map((query) => query.get("contextBookId"))).toEqual(["book-1"]);
  });

  it("tells the book attitude inherits the general one instead of repeating it", async () => {
    respondWith(
      makeCharacterDetails({ appearances: [appearanceIn(firstBook)], globalAttitude: "neutral" }),
    );
    renderPage("tab=books&bookId=book-1");

    const bookAttitude = await screen.findByRole("combobox", { name: attitude.book });

    expect(bookAttitude).toHaveTextContent(attitude.inherit);
    expect(
      screen.getByText(attitude.inheritedCurrent.replace("{attitude}", "Нейтрально")),
    ).toBeInTheDocument();
  });

  it("lists the first appearance of the book detail from chapter to audio position", async () => {
    respondWith(
      makeCharacterDetails({
        appearances: [
          appearanceIn(firstBook, {
            firstAppearanceAudioSeconds: 5075,
            firstAppearanceChapter: "3",
            firstAppearanceNote: "На мосту",
            firstAppearancePage: 42,
          }),
        ],
      }),
    );
    renderPage("tab=books&bookId=book-1");

    const firstAppearance = await screen.findByRole("group", { name: "Перша поява" });

    expect(
      within(firstAppearance)
        .getAllByRole("listitem")
        .map((position) => position.textContent),
    ).toEqual(["Розділ 3", "стор. 42", "Аудіо 01:24:35"]);
    expect(screen.getByRole("group", { name: "Нотатка про першу появу" })).toHaveTextContent(
      "На мосту",
    );
  });

  it("clamps the book texts of the book detail to seven lines", async () => {
    respondWith(
      makeCharacterDetails({
        appearances: [
          appearanceIn(firstBook, {
            appearanceNotes: "Шрам через око",
            description: "Мандрує трактом",
          }),
        ],
      }),
    );
    renderPage("tab=books&bookId=book-1");

    const bookDescription = await screen.findByRole("group", {
      name: "Загальний опис у цій книзі",
    });
    const appearanceNotes = screen.getByRole("group", { name: "Особливості зовнішності" });

    expect(within(bookDescription).getByText("Мандрує трактом")).toHaveAttribute(
      "data-collapsed-lines",
      "7",
    );
    expect(within(appearanceNotes).getByText("Шрам через око")).toHaveAttribute(
      "data-collapsed-lines",
      "7",
    );
  });

  it("names the species by its label in the current locale", async () => {
    respondWith(makeCharacterDetails({ species: SPECIES_REFS.witcher }));
    renderPage();

    await screen.findByRole("heading", { level: 1, name: "Ґеральт" });

    expect(screen.getByText("Відьмак")).toBeInTheDocument();
    expect(screen.queryByText("Witcher")).not.toBeInTheDocument();
  });
});

describe("CharacterDetailsPage forms", () => {
  const showForms = messages.characters.spoiler.show.forms;
  const SPOILER_FORM = makeForm(1, { isSpoiler: true, name: "Справжня подоба" });

  function formHeadings(): string[] {
    return within(screen.getByRole("group", { name: "Форми та образи" }))
      .queryAllByRole("heading", { level: 3 })
      .map((heading) => heading.textContent ?? "");
  }

  async function refetchProfile(queryClient: QueryClient) {
    await act(() =>
      queryClient.invalidateQueries({ queryKey: characterKeys.detailsScope("char-1") }),
    );
  }

  function serveSpoilerFormBehind(masked: { hiddenFields: string[] }) {
    respondToDetails = (url) =>
      jsonResponse(
        url.includes("revealFieldIds=forms")
          ? makeCharacterDetails({ forms: [makeForm(0), SPOILER_FORM] })
          : makeCharacterDetails({ forms: [makeForm(0)], hiddenFields: masked.hiddenFields }),
      );
  }

  it("shows four forms first and the rest on demand", async () => {
    respondWith(
      makeCharacterDetails({ forms: Array.from({ length: 6 }, (_, index) => makeForm(index)) }),
    );
    renderPage();

    await screen.findByRole("heading", { name: "Форми та образи" });
    expect(formHeadings()).toHaveLength(4);

    await userEvent.click(screen.getByRole("button", { name: "Показати всі" }));
    expect(formHeadings()).toHaveLength(6);
  });

  it("reveals the spoiler forms only on request, in position order and all at once", async () => {
    const visible = Array.from({ length: 5 }, (_, index) => makeForm(index * 2));
    const spoilers = [
      makeForm(1, { isSpoiler: true, name: "Справжня подоба" }),
      makeForm(3, { isSpoiler: true }),
    ];
    respondToDetails = (url) =>
      jsonResponse(
        url.includes("revealFieldIds=forms")
          ? makeCharacterDetails({
              forms: [...visible, ...spoilers].sort(
                (left, right) => left.position - right.position,
              ),
            })
          : makeCharacterDetails({ forms: visible, hiddenFields: ["forms"] }),
      );
    renderPage();

    await screen.findByRole("button", { name: messages.characters.spoiler.show.forms });
    expect(document.body).not.toHaveTextContent("Справжня подоба");

    await userEvent.click(
      screen.getByRole("button", { name: messages.characters.spoiler.show.forms }),
    );

    await waitFor(() => expect(formHeadings()).toHaveLength(7));
    expect(formHeadings().slice(0, 3)).toEqual(["Форма 0", "Справжня подоба", "Форма 2"]);
    expect(
      screen.queryByRole("button", { name: messages.characters.spoiler.show.forms }),
    ).not.toBeInTheDocument();
    expect(characterRequests().at(-1)?.getAll("revealFieldIds")).toEqual(["forms"]);
  });

  it("keeps the masked forms when the reveal fails", async () => {
    respondToDetails = (url) =>
      url.includes("revealFieldIds")
        ? jsonResponse({ message: "boom" }, 500)
        : jsonResponse(makeCharacterDetails({ forms: [makeForm(0)], hiddenFields: ["forms"] }));
    renderPage();

    await userEvent.click(
      await screen.findByRole("button", { name: messages.characters.spoiler.show.forms }),
    );

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Не вдалося показати приховане"));
    expect(
      screen.getByRole("button", { name: messages.characters.spoiler.show.forms }),
    ).toBeInTheDocument();
    expect(formHeadings()).toEqual(["Форма 0"]);
  });

  it("masks the revealed forms again once the profile comes back with other hidden fields", async () => {
    const masked = { hiddenFields: ["forms"] };
    serveSpoilerFormBehind(masked);
    const { queryClient } = renderPage();
    await userEvent.click(await screen.findByRole("button", { name: showForms }));
    await waitFor(() => expect(formHeadings()).toEqual(["Форма 0", SPOILER_FORM.name]));

    masked.hiddenFields = ["forms", "description"];
    await refetchProfile(queryClient);

    expect(await screen.findByRole("button", { name: showForms })).toBeInTheDocument();
    expect(formHeadings()).toEqual(["Форма 0"]);
  });

  it("ignores a reveal that answers after the hidden fields changed and changed back", async () => {
    const masked = { hiddenFields: ["forms"] };
    serveSpoilerFormBehind(masked);
    let releaseReveal: () => void = () => undefined;
    const revealHeld = new Promise<void>((resolve) => {
      releaseReveal = resolve;
    });
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) =>
      String(input).includes("revealFieldIds")
        ? revealHeld.then(() => respondToFetch(input, init))
        : respondToFetch(input, init),
    );
    const { queryClient } = renderPage();
    await userEvent.click(await screen.findByRole("button", { name: showForms }));

    masked.hiddenFields = ["forms", "description"];
    await refetchProfile(queryClient);
    masked.hiddenFields = ["forms"];
    await refetchProfile(queryClient);
    releaseReveal();

    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    expect(formHeadings()).toEqual(["Форма 0"]);
    expect(screen.getByRole("button", { name: showForms })).not.toHaveAttribute("aria-busy");
  });

  it("opens a form portrait in the image viewer", async () => {
    respondWith(
      makeCharacterDetails({
        forms: [makeForm(0, { portrait: spoilerPortrait })],
      }),
    );
    renderPage();

    await userEvent.click(
      await screen.findByRole("button", { name: "Відкрити зображення: Форма 0" }),
    );

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("renders no forms section without forms or a hidden marker", async () => {
    respondWith(makeCharacterDetails());
    renderPage();

    await screen.findByRole("heading", { level: 1, name: "Ґеральт" });

    expect(screen.queryByRole("heading", { name: "Форми та образи" })).not.toBeInTheDocument();
  });
});

const spoilerPortrait: MediaView = {
  contentType: "image/png",
  createdAt: "2026-06-27T00:00:00.000Z",
  height: 512,
  id: "media-portrait-1",
  kind: "avatar",
  name: "portrait.png",
  sizeBytes: 2048,
  urls: { card: "portrait-card.webp", full: "portrait-full.webp", thumb: "portrait-thumb.webp" },
  width: 512,
};

const spoilerCharacter = makeCharacterDetails({
  aliases: [
    {
      bookId: null,
      id: "alias-global-plain",
      isSpoiler: false,
      name: "Ґвинблейд",
      position: 0,
      type: "nickname",
    },
    {
      bookId: null,
      id: "alias-global-spoiler",
      isSpoiler: true,
      name: "Білий Вовк",
      position: 1,
      type: "title",
    },
    {
      bookId: "book-1",
      id: "alias-book-spoiler",
      isSpoiler: true,
      name: "Різник із Блавікену",
      position: 0,
      type: "title",
    },
  ],
  appearances: [
    makeBookCharacterView({
      book: { cover: null, id: "book-1", series: null, title: "Останнє бажання" },
      bookId: "book-1",
      description: "Таємниця Цирі",
      descriptionIsSpoiler: true,
      displayName: "Вовк із Рівії",
      displayNameIsSpoiler: true,
      importance: "central",
      portrait: spoilerPortrait,
      portraitIsSpoiler: true,
      roles: [
        {
          customRole: null,
          id: "role-plain",
          isSpoiler: false,
          position: 0,
          roleType: "protagonist",
        },
        {
          customRole: null,
          id: "role-spoiler",
          isSpoiler: true,
          position: 1,
          roleType: "love_interest",
        },
      ],
      status: "dead",
      statusIsSpoiler: true,
    }),
  ],
});

const MASKED_VALUES = [
  "Вовк із Рівії",
  "Білий Вовк",
  "Різник із Блавікену",
  "Любовний інтерес",
  "Таємниця Цирі",
  "Мертвий",
];

class LoadedImage extends EventTarget {
  complete = true;
  crossOrigin: null | string = null;
  naturalWidth = 1;
  referrerPolicy = "";
  src = "";
}

function maskedSpoilerCharacter(url: string): CharacterDetailsView {
  const revealed = new URL(url, "http://localhost").searchParams.getAll("revealFieldIds");
  const isRevealed = (key: string) => revealed.includes(key);

  return {
    ...spoilerCharacter,
    aliases: spoilerCharacter.aliases.filter(
      (alias) =>
        !alias.isSpoiler || isRevealed(alias.bookId === null ? "globalAliases" : "bookAliases"),
    ),
    appearances: spoilerCharacter.appearances.map((appearance) => ({
      ...appearance,
      description: isRevealed("description") ? appearance.description : null,
      displayName: isRevealed("displayName") ? appearance.displayName : null,
      hiddenFields: ["description", "displayName", "portrait", "roles", "status"].filter(
        (key) => !isRevealed(key),
      ),
      portrait: isRevealed("portrait") ? appearance.portrait : null,
      roles: appearance.roles.filter((role) => !role.isSpoiler || isRevealed("roles")),
      status: isRevealed("status") ? appearance.status : null,
    })),
    hiddenFields: ["globalAliases", "bookAliases"].filter((key) => !isRevealed(key)),
  };
}

function revealedGlobalKeysPerRequest(): string[][] {
  return characterRequests()
    .filter((query) => !query.has("contextBookId"))
    .map((query) => query.getAll("revealFieldIds"));
}

function revealedKeysPerRequest(): string[][] {
  return contextualRequests().map((query) => query.getAll("revealFieldIds"));
}

describe("CharacterDetailsPage spoiler reveal in the book detail", () => {
  const BOOK_DETAIL = "tab=books&bookId=book-1";
  const spoilerCopy = messages.characters.spoiler;

  beforeEach(() => {
    vi.stubGlobal("Image", LoadedImage);
    respondToDetails = (url) => jsonResponse(maskedSpoilerCharacter(url));
  });

  it("keeps every masked value out of the page before anything is revealed", async () => {
    renderPage(BOOK_DETAIL);

    expect(await screen.findByText("Протагоніст")).toBeInTheDocument();

    for (const value of MASKED_VALUES) {
      expect(document.body).not.toHaveTextContent(value);
    }
    expect(revealedKeysPerRequest()).toEqual([[]]);
  });

  it("asks the book details for the roles and then shows the spoiler role", async () => {
    renderPage(BOOK_DETAIL);

    await userEvent.click(await screen.findByRole("button", { name: spoilerCopy.show.roles }));

    expect(await screen.findByText("Любовний інтерес")).toBeInTheDocument();
    expect(revealedKeysPerRequest().at(-1)).toEqual(["roles"]);
    expect(revealedGlobalKeysPerRequest()).toEqual([[]]);
    expect(screen.queryByRole("button", { name: spoilerCopy.show.roles })).not.toBeInTheDocument();
  });

  it("keeps the page and marks only the clicked button as pending while a reveal loads", async () => {
    let releaseReveal: () => void = () => undefined;
    const revealHeld = new Promise<void>((resolve) => {
      releaseReveal = resolve;
    });
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) =>
      String(input).includes("revealFieldIds")
        ? revealHeld.then(() => respondToFetch(input, init))
        : respondToFetch(input, init),
    );
    renderPage(BOOK_DETAIL);

    const rolesButton = await screen.findByRole("button", { name: spoilerCopy.show.roles });
    await userEvent.click(rolesButton);

    expect(rolesButton).toBeEnabled();
    expect(rolesButton).toHaveAttribute("aria-busy", "true");
    expect(rolesButton).toHaveFocus();
    expect(screen.getByRole("heading", { level: 1, name: "Ґеральт" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: spoilerCopy.show.bookAliases })).toBeEnabled();
    expect(screen.getByRole("button", { name: spoilerCopy.show.bookAliases })).not.toHaveAttribute(
      "aria-busy",
    );
    expect(screen.getByRole("button", { name: spoilerCopy.show.status })).not.toHaveAttribute(
      "aria-busy",
    );

    await userEvent.click(rolesButton);
    expect(revealedKeysPerRequest()).toEqual([[], ["roles"]]);

    releaseReveal();
    expect(await screen.findByText("Любовний інтерес")).toBeInTheDocument();
  });

  it("announces the hidden roles with a single button and no count", async () => {
    renderPage(BOOK_DETAIL);

    expect(await screen.findByRole("button", { name: spoilerCopy.show.roles })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /ролі/ })).toEqual([
      screen.getByRole("button", { name: spoilerCopy.show.roles }),
    ]);
    expect(
      within(screen.getByRole("group", { name: "Ролі в сюжеті" })).queryByText(/\d/),
    ).not.toBeInTheDocument();
  });

  it("reveals the book aliases from their own group and leaves the global ones masked", async () => {
    renderPage(BOOK_DETAIL);

    const bookAliases = await screen.findByRole("group", { name: "Інші імена в цій книзі" });
    await userEvent.click(
      within(bookAliases).getByRole("button", { name: spoilerCopy.show.bookAliases }),
    );

    expect(await within(bookAliases).findByText("Різник із Блавікену")).toBeInTheDocument();
    expect(revealedKeysPerRequest().at(-1)).toEqual(["bookAliases"]);
    expect(document.body).not.toHaveTextContent("Білий Вовк");
  });

  it("keeps the hero on the general name once the book name is revealed", async () => {
    renderPage(BOOK_DETAIL);

    await userEvent.click(
      await screen.findByRole("button", { name: spoilerCopy.show.displayName }),
    );

    expect(await screen.findAllByText("Вовк із Рівії")).not.toHaveLength(0);
    expect(revealedKeysPerRequest().at(-1)).toEqual(["displayName"]);
    expect(screen.getByRole("heading", { level: 1, name: "Ґеральт" })).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 1, name: "Вовк із Рівії" }),
    ).not.toBeInTheDocument();
  });

  it("shows a masked status only after its reveal", async () => {
    renderPage(BOOK_DETAIL);

    await userEvent.click(await screen.findByRole("button", { name: spoilerCopy.show.status }));

    expect(await screen.findAllByText("Мертвий")).not.toHaveLength(0);
    expect(revealedKeysPerRequest().at(-1)).toEqual(["status"]);
  });

  it("M04 reveals the status only and leaves the description masked with its own Show", async () => {
    renderPage(BOOK_DETAIL);

    await userEvent.click(await screen.findByRole("button", { name: spoilerCopy.show.status }));

    await screen.findAllByText("Мертвий");
    expect(screen.getByRole("button", { name: spoilerCopy.show.description })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: spoilerCopy.hide.description }),
    ).not.toBeInTheDocument();
  });

  it("M04 W91 moves the focus to Hide status once the status shows and announces it", async () => {
    renderPage(BOOK_DETAIL);

    await userEvent.click(await screen.findByRole("button", { name: spoilerCopy.show.status }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: spoilerCopy.hide.status })).toHaveFocus(),
    );
    expect(await screen.findByText(messages.common.spoiler.revealed)).toHaveAttribute(
      "aria-live",
      "polite",
    );
  });

  it("M04 W92 masks the status again on Hide, focuses Show and drops the status reveal", async () => {
    renderPage(BOOK_DETAIL);
    await userEvent.click(await screen.findByRole("button", { name: spoilerCopy.show.status }));
    await screen.findAllByText("Мертвий");

    await userEvent.click(screen.getByRole("button", { name: spoilerCopy.hide.status }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: spoilerCopy.show.status })).toHaveFocus(),
    );
    expect(screen.queryByText("Мертвий")).not.toBeInTheDocument();
    expect(await screen.findByText(messages.common.spoiler.concealed)).toHaveAttribute(
      "aria-live",
      "polite",
    );
  });

  it("leaves the focus alone while the book detail loads", async () => {
    renderPage(BOOK_DETAIL);

    await screen.findByText("Протагоніст");

    expect(document.body).toHaveFocus();
  });

  it.each<{ hide: string; show: string }>([
    { hide: spoilerCopy.hide.status, show: spoilerCopy.show.status },
    { hide: spoilerCopy.hide.roles, show: spoilerCopy.show.roles },
    { hide: spoilerCopy.hide.bookAliases, show: spoilerCopy.show.bookAliases },
  ])("moves the focus from $show to $hide once the value shows", async ({ hide, show }) => {
    renderPage(BOOK_DETAIL);

    (await screen.findByRole("button", { name: show })).focus();
    await userEvent.keyboard("{Enter}");

    await waitFor(() => expect(screen.getByRole("button", { name: hide })).toHaveFocus());
    expect(document.body).not.toHaveFocus();
  });

  it("starts over with nothing revealed after the page is mounted again", async () => {
    const { queryClient, unmount } = renderPage(BOOK_DETAIL);

    await userEvent.click(await screen.findByRole("button", { name: spoilerCopy.show.roles }));
    await screen.findByText("Любовний інтерес");
    unmount();
    renderPage(BOOK_DETAIL, { queryClient });

    expect(await screen.findByRole("button", { name: spoilerCopy.show.roles })).toBeInTheDocument();
    expect(screen.queryByText("Любовний інтерес")).not.toBeInTheDocument();
    expect(revealedKeysPerRequest().at(-1)).toEqual([]);
  });
});

describe("CharacterDetailsPage spoiler reveal on the global profile", () => {
  const spoilerCopy = messages.characters.spoiler;

  beforeEach(() => {
    respondToDetails = (url) => jsonResponse(maskedSpoilerCharacter(url));
  });

  it("reveals the hidden global aliases through the global details", async () => {
    renderPage();

    const globalAliases = await screen.findByRole("group", { name: "Інші імена персонажа" });
    await userEvent.click(
      within(globalAliases).getByRole("button", { name: spoilerCopy.show.globalAliases }),
    );

    expect(await within(globalAliases).findByText("Білий Вовк")).toBeInTheDocument();
    expect(revealedGlobalKeysPerRequest().at(-1)).toEqual(["globalAliases"]);
    expect(contextualRequests()).toHaveLength(0);
  });

  it("renders no book alias group even while the book aliases are hidden", async () => {
    renderPage();

    await screen.findByRole("group", { name: "Інші імена персонажа" });

    expect(screen.getAllByRole("group", { name: /Інші імена/ })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: spoilerCopy.show.globalAliases })).toHaveLength(1);
    expect(
      screen.queryByRole("button", { name: spoilerCopy.show.bookAliases }),
    ).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("Різник із Блавікену");
  });

  it("offers no reveal of a book field on the overview of a single book character", async () => {
    renderPage();

    await screen.findByRole("group", { name: "Інші імена персонажа" });

    expect(screen.queryByRole("button", { name: spoilerCopy.show.roles })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: spoilerCopy.show.displayName }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: spoilerCopy.show.status })).not.toBeInTheDocument();
  });
});

describe("CharacterDetailsPage overview", () => {
  const grow = messages.characters.page.hub.grow;
  const recentFactsCopy = messages.characters.page.hub.recentFacts;
  const tabs = messages.characters.facts.tabs;
  const factsTab = new RegExp(`^${tabs.facts}`, "u");

  function characterWithoutDetails(
    overrides: Partial<CharacterDetailsView> = {},
  ): CharacterDetailsView {
    return makeCharacterDetails({
      appearances: [appearanceIn(firstBook, { status: null })],
      entityKind: "unknown",
      ...overrides,
    });
  }

  async function countersSettled() {
    await screen.findByRole("button", { name: "0 фактів" });
    await screen.findByRole("button", { name: "0 зв’язків" });
    await screen.findByRole("button", { name: "0 нотаток" });
  }

  it.each(["", "tab=facts"])(
    "shows the neutral description once, in the hero, clamped to three lines (%j)",
    async (search) => {
      respondWith(
        makeCharacterDetails({
          appearances: [appearanceIn(firstBook)],
          neutralDescription: "Мисливець на чудовиськ",
        }),
      );
      renderPage(search);

      const hero = containerOf(
        await screen.findByRole("heading", { level: 1, name: "Ґеральт" }),
        "section",
      );

      expect(screen.getAllByText("Мисливець на чудовиськ")).toHaveLength(1);
      expect(within(hero).getByText("Мисливець на чудовиськ")).toHaveAttribute(
        "data-collapsed-lines",
        "3",
      );
    },
  );

  it("invites to fill an empty profile and edits the general profile from the grow card", async () => {
    respondWith(characterWithoutDetails());
    renderPage();

    expect(await screen.findAllByRole("heading", { name: grow.title })).toHaveLength(1);
    const growCard = within(overviewCard(grow.title));
    expect(growCard.getByRole("link", { name: grow.descriptionAction })).toHaveAttribute(
      "href",
      "/characters/char-1/edit",
    );
    expect(growCard.getByRole("button", { name: grow.factAction })).toBeInTheDocument();
    expect(growCard.getByRole("button", { name: grow.relationshipAction })).toBeInTheDocument();
  });

  it("keeps the grow card for a profile whose only book text is masked", async () => {
    respondWith(
      characterWithoutDetails({
        appearances: [appearanceIn(firstBook, { hiddenFields: ["description"], status: null })],
      }),
    );
    renderPage();

    expect(await screen.findByRole("heading", { level: 2, name: grow.title })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: messages.characters.spoiler.show.description }),
    ).not.toBeInTheDocument();
  });

  it.each<{ overrides: Partial<CharacterDetailsView>; shown: string }>([
    { overrides: { forms: [makeForm(0)] }, shown: "Форма 0" },
    { overrides: { hiddenFields: ["forms"] }, shown: messages.characters.spoiler.show.forms },
    {
      overrides: { neutralDescription: "Мисливець на чудовиськ" },
      shown: "Мисливець на чудовиськ",
    },
    {
      overrides: {
        appearances: [
          appearanceIn(firstBook, { personalImpression: "Втомлений, але чесний", status: null }),
        ],
      },
      shown: "Втомлений, але чесний",
    },
  ])("keeps the grow card away once the profile shows $shown", async ({ overrides, shown }) => {
    respondWith(characterWithoutDetails(overrides));
    renderPage();

    expect(await screen.findByText(shown)).toBeInTheDocument();
    await countersSettled();

    expect(screen.queryByRole("heading", { name: grow.title })).not.toBeInTheDocument();
  });

  it("lists up to three recent facts of every book with their source book", async () => {
    respondToFacts = () =>
      jsonResponse(
        pageOf(
          [
            aggregateFact(1, firstBook),
            aggregateFact(2, secondBook),
            aggregateFact(3, firstBook),
            aggregateFact(4, firstBook),
          ],
          7,
        ),
      );
    respondWith(
      makeCharacterDetails({ appearances: [appearanceIn(firstBook), appearanceIn(secondBook)] }),
    );
    renderPage();

    await screen.findByRole("button", { name: recentFactsCopy.all.replace("{count}", "7") });

    const recentFacts = overviewCard(recentFactsCopy.title);
    expect(
      within(recentFacts)
        .getAllByRole("heading", { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(["Факт 1", "Факт 2", "Факт 3"]);
    expect(recentFacts).toHaveTextContent(secondBook.title);
  });

  it("moves focus to the facts panel once all facts open from the recent facts card", async () => {
    respondToFacts = () => jsonResponse(pageOf([aggregateFact(1, firstBook)]));
    renderPage();

    await userEvent.click(
      await screen.findByRole("button", { name: recentFactsCopy.all.replace("{count}", "1") }),
    );

    const factsPanel = await screen.findByRole("tabpanel", { name: factsTab });
    await waitFor(() => expect(factsPanel).toHaveFocus());
    expect(screen.getByRole("tab", { name: factsTab })).toHaveAttribute("aria-selected", "true");
  });

  it("focuses the facts panel the page is on now, not the tab it opened on, once all facts open", async () => {
    respondToFacts = () => jsonResponse(pageOf([aggregateFact(1, firstBook)]));
    renderPage("tab=relationships");
    await screen.findByRole("tabpanel", { name: new RegExp(`^${tabs.relationships}`, "u") });

    await userEvent.click(screen.getByRole("tab", { name: tabs.overview }));
    await userEvent.click(
      await screen.findByRole("button", { name: recentFactsCopy.all.replace("{count}", "1") }),
    );

    const factsPanel = await screen.findByRole("tabpanel", { name: factsTab });
    await waitFor(() => expect(factsPanel).toHaveFocus());
  });

  it("shows the latest notes and opens all of them in the notes tab", async () => {
    const notesTab = new RegExp(`^${tabs.notes}`, "u");
    respondToNotes = () => jsonResponse(pageOf([makeBookNote({ title: "Сон про пустелю" })]));
    renderPage();

    const recentNotes = await screen.findByRole("heading", {
      name: messages.notes.characterHub.recentTitle,
    });
    expect(await screen.findByText("Сон про пустелю")).toBeInTheDocument();
    expect(recentNotes).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", {
        name: messages.notes.characterHub.all.replace("{count}", "1"),
      }),
    );

    expect(await screen.findByRole("tab", { name: notesTab })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("keeps adding a fact in the recent facts card without the all facts link while there are none", async () => {
    respondWith(
      makeCharacterDetails({
        appearances: [appearanceIn(firstBook)],
        neutralDescription: "Мисливець на чудовиськ",
      }),
    );
    renderPage();

    await screen.findByText(recentFactsCopy.empty);
    const recentFacts = overviewCard(recentFactsCopy.title);

    expect(
      within(recentFacts).getByRole("button", { name: messages.characters.facts.add }),
    ).toBeInTheDocument();
    expect(
      within(recentFacts).queryByRole("button", { name: /^Усі факти/u }),
    ).not.toBeInTheDocument();
  });

  it("opens the narrow overview of an empty profile with the quick info and then the grow card", async () => {
    respondWith(makeCharacterDetails({ appearances: [appearanceIn(firstBook)] }));
    renderPage();

    await screen.findByRole("heading", { level: 2, name: grow.title });

    const overviewPanel = screen.getByRole("tabpanel", { name: tabs.overview });
    const headings = within(overviewPanel).getAllByRole("heading", { level: 2 });
    expect(headings.slice(0, 2).map((heading) => heading.textContent)).toEqual([
      "Швидка інформація",
      grow.title,
    ]);
    expect(screen.queryByRole("heading", { name: recentFactsCopy.title })).not.toBeInTheDocument();
  });

  describe("impression", () => {
    const impressions = messages.characters.page.hub.impressions;

    it("shows up to three safe impressions of the books and skips the spoiler and hidden ones", async () => {
      const impressionOverrides = [
        { personalImpression: "Перше враження" },
        { personalImpression: "Спойлерне враження", personalImpressionIsSpoiler: true },
        { hiddenFields: ["personalImpression"] },
        { personalImpression: "Четверте враження" },
        { personalImpression: "П’яте враження" },
        { personalImpression: "Шосте враження" },
      ];
      respondWith(
        makeCharacterDetails({
          appearances: impressionOverrides.map((overrides, index) =>
            appearanceIn(bookOf(`book-${index + 1}`, `Книга ${index + 1}`), overrides),
          ),
        }),
      );
      renderPage();

      expect(await screen.findByText("Перше враження")).toBeInTheDocument();
      expect(screen.getByText("Четверте враження")).toBeInTheDocument();
      expect(screen.getByText("П’яте враження")).toBeInTheDocument();
      expect(screen.queryByText("Спойлерне враження")).not.toBeInTheDocument();
      expect(screen.queryByText("Шосте враження")).not.toBeInTheDocument();
    });

    it("opens the books tab with the impressions filter from all impressions", async () => {
      respondWith(
        makeCharacterDetails({
          appearances: [appearanceIn(firstBook, { personalImpression: "Втомлений, але чесний" })],
        }),
      );
      const lastUrl = showPageLoggingUrl("");

      await userEvent.click(await screen.findByRole("button", { name: impressions.overview.all }));

      expect(
        await screen.findByRole("tab", { name: new RegExp(`^${tabs.books}`, "u") }),
      ).toHaveAttribute("aria-selected", "true");
      expect(lastUrl()).toEqual({ impressions: "with", tab: "books" });
    });

    it("invites to add an impression after the recent facts in a filled profile", async () => {
      respondWith(characterWithoutDetails({ neutralDescription: "Мисливець на чудовиськ" }));
      renderPage();

      await screen.findByText(recentFactsCopy.empty);

      const overviewPanel = screen.getByRole("tabpanel", { name: tabs.overview });
      const orderedTitles = within(overviewPanel)
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent ?? "")
        .filter((title) => [impressions.overview.title, recentFactsCopy.title].includes(title));
      expect(orderedTitles).toEqual([recentFactsCopy.title, impressions.overview.title]);
      const impression = within(overviewCard(impressions.overview.title));
      expect(impression.getByText(impressions.overview.empty)).toBeInTheDocument();
      expect(impression.getByRole("button", { name: impressions.add })).toBeInTheDocument();
    });

    it("opens the impression dialog from the grow card, the only add action of an empty profile", async () => {
      respondWith(characterWithoutDetails());
      renderPage();

      await screen.findByRole("heading", { level: 2, name: grow.title });
      const growButton = within(overviewCard(grow.title)).getByRole("button", {
        name: impressions.add,
      });

      expect(screen.getAllByRole("button", { name: impressions.add })).toEqual([growButton]);
      expect(
        screen.queryByRole("heading", { name: impressions.overview.title }),
      ).not.toBeInTheDocument();
      await userEvent.click(growButton);
      expect(
        await screen.findByRole("dialog", { name: impressions.form.createTitle }),
      ).toBeInTheDocument();
    });

    it("saves a new impression of the only book with its two fields and stays on the overview", async () => {
      const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
      respondWith(characterWithoutDetails({ neutralDescription: "Мисливець на чудовиськ" }));
      renderWithProviders(
        <NuqsTestingAdapter hasMemory onUrlUpdate={onUrlUpdate} searchParams="">
          <CharacterDetailsPage characterId="char-1" />
        </NuqsTestingAdapter>,
      );

      await screen.findByRole("heading", { level: 2, name: impressions.overview.title });
      await userEvent.click(
        within(overviewCard(impressions.overview.title)).getByRole("button", {
          name: impressions.add,
        }),
      );
      const dialog = within(
        await screen.findByRole("dialog", { name: impressions.form.createTitle }),
      );
      await userEvent.type(
        dialog.getByRole("textbox", { name: impressions.form.label }),
        "Втомлений, але чесний",
      );
      const save = dialog.getByRole("button", { name: impressions.form.submitCreate });
      await waitFor(() => expect(save).toBeEnabled());
      await userEvent.click(save);

      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      const patches = fetchMock.mock.calls
        .filter(([, init]) => (init as RequestInit | undefined)?.method === "PATCH")
        .map(([input, init]) => ({
          body: JSON.parse(String((init as RequestInit).body)),
          path: new URL(String(input), "http://localhost").pathname,
        }));
      expect(patches).toEqual([
        {
          body: { personalImpression: "Втомлений, але чесний", personalImpressionIsSpoiler: false },
          path: "/api/books/book-1/characters/char-1",
        },
      ]);
      expect(push).not.toHaveBeenCalled();
      expect(replace).not.toHaveBeenCalled();
      expect(onUrlUpdate).not.toHaveBeenCalled();
      expect(screen.getByRole("tab", { name: tabs.overview })).toHaveAttribute(
        "aria-selected",
        "true",
      );
    });
  });
});

describe("CharacterDetailsPage relationships tab", () => {
  const copy = messages.relationships;
  const tabs = messages.characters.facts.tabs;
  const RELATIONSHIPS_PATH = "/api/character-relationships";
  const DETAILS_PATH = `${RELATIONSHIPS_PATH}/${RELATIONSHIP_FIXTURE.relationshipId}`;
  const GROUPS_PATH = `${RELATIONSHIPS_PATH}/groups`;
  const ROSTER_PATH = /^\/api\/books\/[^/]+\/characters$/;
  const FACTS_PATH = /^\/api\/characters\/[^/]+\/facts$/;
  const CHARACTER_PATH = /^\/api\/characters\/[^/]+$/;
  const EXPLORE_SUMMARY_PATH = /^\/api\/characters\/[^/]+\/explore-summary$/;
  const contextCopy = messages.characters.page.hub.bookContext;
  const recoveryCopy = messages.characters.page.hub.contextRecovery;
  const MASKED_RELATIONSHIP = makeRelationshipListItem({
    relationship: makeMaskedRelationshipEdge(),
  });
  const MASKED_GROUPS_PAGE = makeRelationshipGroupsPage([
    { counterpart: MASKED_RELATIONSHIP.relationship.target, relationships: [MASKED_RELATIONSHIP] },
  ]);
  const RELATIONSHIPS_TAB = new RegExp(`^${tabs.relationships}`, "u");
  const OPEN_RELATIONSHIP = new RegExp(
    `^${RELATIONSHIP_FIXTURE.ciri.name}, ${copy.card.typeHidden}`,
    "u",
  );

  type SentRequest = { body: unknown; method: string; url: URL };

  function createdRelationships(): unknown[] {
    return sentRequests()
      .filter(({ method, url }) => method === "POST" && url.pathname === RELATIONSHIPS_PATH)
      .map(({ body }) => body);
  }

  function listRequests(): Record<string, string>[] {
    return sentRequests()
      .filter(({ method, url }) => method === "GET" && url.pathname === GROUPS_PATH)
      .map(({ url }) => Object.fromEntries(url.searchParams));
  }

  async function openCreateEditor(): Promise<HTMLElement> {
    await userEvent.click(await screen.findByRole("button", { name: copy.toolbar.create }));
    return screen.findByRole("dialog", { name: copy.editor.createTitle });
  }

  function sentRequests(): SentRequest[] {
    return fetchMock.mock.calls.map(([input, init]) => {
      const request = init as RequestInit | undefined;
      const body: unknown = typeof request?.body === "string" ? JSON.parse(request.body) : null;
      return {
        body,
        method: (request?.method ?? "GET").toUpperCase(),
        url: new URL(String(input), "http://localhost"),
      };
    });
  }

  beforeEach(() => {
    respondWith(
      makeCharacterDetails({ appearances: [appearanceIn(firstBook), appearanceIn(secondBook)] }),
    );
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), "http://localhost");
      const method = (init?.method ?? "GET").toUpperCase();
      if (method === "POST" && url.pathname === RELATIONSHIPS_PATH) {
        return Promise.resolve(jsonResponse(makeEditableRelationship(), 201));
      }
      if (method !== "GET") {
        return Promise.reject(new Error(`unexpected ${method} ${url.pathname}`));
      }
      if (url.pathname === RELATIONSHIPS_PATH) {
        return Promise.resolve(jsonResponse(makeRelationshipPage([MASKED_RELATIONSHIP])));
      }
      if (url.pathname === GROUPS_PATH) {
        return Promise.resolve(jsonResponse(MASKED_GROUPS_PAGE));
      }
      if (url.pathname === DETAILS_PATH) {
        const relationship =
          url.searchParams.get("revealType") === "true"
            ? makeRelationshipEdge()
            : makeMaskedRelationshipEdge();
        return Promise.resolve(jsonResponse(makeRelationshipDetails({ relationship })));
      }
      if (ROSTER_PATH.test(url.pathname)) {
        return Promise.resolve(
          jsonResponse(makeCharacterPage([makeRosterCharacter(RELATIONSHIP_FIXTURE.ciri)])),
        );
      }
      if (BOOK_CHARACTER_SUMMARY_PATH.test(url.pathname)) {
        return Promise.resolve(
          jsonResponse(makeBookCharacterSummary({ totalVisibleCharacters: 2 })),
        );
      }
      if (EXPLORE_SUMMARY_PATH.test(url.pathname)) {
        return Promise.resolve(respondToExploreSummary());
      }
      if (FACTS_PATH.test(url.pathname) || url.pathname === STUBBED_ROUTES.notes) {
        return Promise.resolve(jsonResponse(pageOf([])));
      }
      if (CHARACTER_PATH.test(url.pathname)) {
        return Promise.resolve(respondToDetails(String(input)));
      }
      return Promise.reject(new Error(`unexpected ${method} ${url.pathname}`));
    });
  });

  it("opens the tab from the URL and lists the relationships of the character in the book of relContext", async () => {
    renderPage("tab=relationships&relContext=book-1", {
      queryClient: createTestQueryClient({ staleTime: Infinity }),
    });

    expect(await screen.findByRole("button", { name: OPEN_RELATIONSHIP })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: RELATIONSHIPS_TAB })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("combobox", { name: contextCopy.label })).toHaveTextContent(
      firstBook.title,
    );
    expect(listRequests()).toContainEqual(
      expect.objectContaining({ characterId: "char-1", contextBookId: "book-1" }),
    );
  });

  it("lists the relationships across every book without relContext", async () => {
    renderPage("tab=relationships");

    await screen.findByRole("button", { name: OPEN_RELATIONSHIP });

    expect(listRequests()).toContainEqual(expect.objectContaining({ characterId: "char-1" }));
    expect(listRequests().filter((query) => "contextBookId" in query)).toEqual([]);
    expect(screen.getByRole("combobox", { name: contextCopy.label })).toHaveTextContent(
      contextCopy.all,
    );
  });

  it("returns from the book to every relationship and drops relContext", async () => {
    const lastUrl = showPageLoggingUrl("tab=relationships&relContext=book-1");

    await userEvent.click(await screen.findByRole("combobox", { name: contextCopy.label }));
    await userEvent.click(await screen.findByRole("option", { name: contextCopy.all }));

    await waitFor(() => expect(lastUrl()).toEqual({ tab: "relationships" }));
    expect(screen.getByRole("combobox", { name: contextCopy.label })).toHaveTextContent(
      contextCopy.all,
    );
  });

  it("offers a way back to every relationship for a book the character is not in", async () => {
    const lastUrl = showPageLoggingUrl("tab=relationships&relContext=book-404");

    await screen.findByRole("heading", { name: recoveryCopy.title });
    await userEvent.click(screen.getByRole("button", { name: recoveryCopy.showAllBooks }));

    await waitFor(() => expect(lastUrl()).toEqual({ tab: "relationships" }));
    expect(await screen.findByRole("button", { name: OPEN_RELATIONSHIP })).toBeInTheDocument();
  });

  it("asks for no list while the book of relContext is unavailable", async () => {
    renderPage("tab=relationships&relContext=book-404&relSort=newest");

    await screen.findByRole("heading", { name: recoveryCopy.title });
    await screen.findByRole("button", { name: "1 зв’язок" });

    expect(listRequests()).toEqual([
      { characterId: "char-1", pageNumber: "1", pageSize: "20", sort: "name_asc" },
    ]);
  });

  it("starts a relationship from the surroundings of an opened book for that book without asking for one", async () => {
    renderPage("tab=books&bookId=book-2");

    await screen.findByRole("heading", { level: 1, name: "Ґеральт" });
    await userEvent.click(
      await within(sidebar()).findByRole("button", { name: copy.toolbar.create }),
    );

    const editor = within(await screen.findByRole("dialog", { name: copy.editor.createTitle }));
    expect(editor.getByText(secondBook.title)).toBeInTheDocument();
    expect(
      editor.queryByRole("combobox", { name: copy.editor.book.label }),
    ).not.toBeInTheDocument();
  });

  it.each([
    {
      search: "",
      settled: () => screen.findByRole("tabpanel", { name: tabs.overview }),
      tab: tabs.overview,
    },
    {
      search: "tab=facts",
      settled: () => screen.findByRole("heading", { name: messages.characters.facts.empty.title }),
      tab: tabs.facts,
    },
  ])("asks only for the relationship summary on the $tab tab", async ({ search, settled }) => {
    renderPage(search);

    await settled();

    await waitFor(() =>
      expect(
        sentRequests()
          .filter(({ url }) => url.pathname.startsWith(RELATIONSHIPS_PATH))
          .map(({ url }) => url.pathname),
      ).toEqual([GROUPS_PATH]),
    );
  });

  it("closes the details and masks the revealed type again when relContext changes", async () => {
    const { rerender } = renderWithProviders(pageAt("tab=relationships&relContext=book-1"));

    await userEvent.click(await screen.findByRole("button", { name: OPEN_RELATIONSHIP }));
    const firstDetails = await screen.findByRole("dialog", { name: copy.details.title });
    await userEvent.click(
      await within(firstDetails).findByRole("button", { name: copy.details.type.reveal }),
    );
    await within(firstDetails).findByText(copy.types.guardian_of);

    rerender(pageAt("tab=relationships&relContext=book-2"));

    await waitFor(() =>
      expect(listRequests().map((query) => query.contextBookId)).toContain("book-2"),
    );
    const openInNextBook = await screen.findByRole("button", { name: OPEN_RELATIONSHIP });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await userEvent.click(openInNextBook);
    const nextDetails = await screen.findByRole("dialog", { name: copy.details.title });

    expect(await within(nextDetails).findByText(copy.details.type.hiddenTitle)).toBeInTheDocument();
    expect(within(nextDetails).queryByText(copy.types.guardian_of)).not.toBeInTheDocument();
    const nextBookReveals = sentRequests()
      .filter(
        ({ url }) =>
          url.pathname === DETAILS_PATH && url.searchParams.get("contextBookId") === "book-2",
      )
      .map(({ url }) => url.searchParams.get("revealType"));
    expect(nextBookReveals).toContain(null);
    expect(nextBookReveals).not.toContain("true");
  });

  it("opens the editor with the character of the page fixed as a participant", async () => {
    renderPage("tab=relationships&relContext=book-1");

    const editor = within(await openCreateEditor());

    expect(containerOf(editor.getByText(copy.editor.participants.focus), "div")).toHaveTextContent(
      "Ґеральт",
    );
    expect(
      editor.queryByRole("combobox", { name: copy.editor.participants.source }),
    ).not.toBeInTheDocument();
    expect(
      editor.getByRole("combobox", { name: copy.editor.participants.target }),
    ).toBeInTheDocument();
  });

  it("saves a relationship created in the book of relContext for that book without asking for one", async () => {
    const { book, ciri, geralt, secondBook } = RELATIONSHIP_FIXTURE;
    respondWith(
      makeCharacterDetails({
        appearances: [book, secondBook].map(({ id, title }) =>
          appearanceIn(bookOf(id, title), { characterId: geralt.id }),
        ),
        id: geralt.id,
      }),
    );
    renderWithProviders(
      <NuqsTestingAdapter searchParams={`tab=relationships&relContext=${book.id}`}>
        <CharacterDetailsPage characterId={geralt.id} />
      </NuqsTestingAdapter>,
    );

    const editor = within(await openCreateEditor());
    await userEvent.click(editor.getByRole("combobox", { name: copy.editor.participants.target }));
    await userEvent.click(await screen.findByRole("option", { name: new RegExp(`${ciri.name}$`) }));
    await userEvent.click(editor.getByRole("combobox", { name: copy.editor.type.label }));
    await userEvent.click(
      await screen.findByRole("option", { name: new RegExp(`^${copy.types.guardian_of}`) }),
    );
    const roles = await editor.findByRole("radiogroup", {
      name: copy.editor.role.types.guardian_of.question,
    });
    await userEvent.click(within(roles).getByRole("radio", { name: geralt.name }));
    const create = editor.getByRole("button", { name: copy.editor.actions.create });

    expect(editor.getByText(book.title)).toBeInTheDocument();
    expect(
      editor.queryByRole("combobox", { name: copy.editor.book.label }),
    ).not.toBeInTheDocument();
    await userEvent.click(create);
    await waitFor(() => expect(createdRelationships()).toHaveLength(1));
    expect(createdRelationships()[0]).toMatchObject({
      initialBookStates: [{ bookId: book.id }],
      sourceCharacterId: geralt.id,
      targetCharacterId: ciri.id,
    });
  });
});

describe("CharacterDetailsPage relationship summary", () => {
  const FILTERED_SEARCH = "relQ=ціри&relCat=romantic&relCanon=true&relSort=newest";
  const tabs = messages.characters.facts.tabs;
  const familyGroup = {
    counterpart: makeRelationshipParticipant(RELATIONSHIP_FIXTURE.ciri),
    relationships: [makeRelationshipListItem()],
  };
  const romanticGroup = {
    counterpart: makeRelationshipParticipant(RELATIONSHIP_FIXTURE.yennefer),
    relationships: [
      makeRelationshipListItem({
        relationship: makeRelationshipEdge({
          category: "romantic",
          id: "rel-2",
          target: makeRelationshipParticipant(RELATIONSHIP_FIXTURE.yennefer),
          type: "partner_of",
        }),
      }),
    ],
  };

  function groupRequests(): Record<string, string>[] {
    return fetchMock.mock.calls
      .map(([input]) => new URL(String(input), "http://localhost"))
      .filter((url) => url.pathname === STUBBED_ROUTES.relationshipGroups)
      .map((url) => Object.fromEntries(url.searchParams));
  }

  beforeEach(() => {
    respondToGroups = (url) =>
      jsonResponse(
        makeRelationshipGroupsPage(
          url.searchParams.has("categories") ||
            url.searchParams.has("q") ||
            url.searchParams.has("contextBookId")
            ? [romanticGroup]
            : [familyGroup, romanticGroup],
        ),
      );
  });

  it("counts every relationship of the character while the list filter in the URL is active", async () => {
    renderPage(FILTERED_SEARCH);

    expect(await screen.findByText("2 персонажі · 2 зв’язки")).toBeInTheDocument();
    expect(groupRequests()).toEqual([
      {
        characterId: "char-1",
        pageNumber: "1",
        pageSize: "20",
        sort: "name_asc",
      },
    ]);
  });

  it("keeps the hero counters global while the list is scoped to the book of relContext", async () => {
    respondWith(
      makeCharacterDetails({ appearances: [appearanceIn(firstBook), appearanceIn(secondBook)] }),
    );
    renderPage("tab=relationships&relContext=book-1");

    expect(await screen.findByRole("button", { name: "2 персонажі" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "2 зв’язки" })).toBeInTheDocument();
    await waitFor(() =>
      expect(groupRequests()).toContainEqual(expect.objectContaining({ contextBookId: "book-1" })),
    );
  });

  it("opens the global list with only the clicked category and keeps the sort", async () => {
    const lastUrl = showPageLoggingUrl(
      "relContext=book-1&relQ=ціри&relCat=romantic&relCanon=true&relSort=newest&relType=partner_of",
    );

    await userEvent.click(await screen.findByRole("button", { name: "Родина: 1 зв’язок" }));

    expect(
      await screen.findByRole("tab", { name: new RegExp(`^${tabs.relationships}`, "u") }),
    ).toHaveAttribute("aria-selected", "true");
    await waitFor(() =>
      expect(lastUrl()).toEqual({ relCat: "family", relSort: "newest", tab: "relationships" }),
    );
  });

  it("focuses the relationships panel after a category in the narrow overview opens it", async () => {
    const relationshipsTab = new RegExp(`^${tabs.relationships}`, "u");
    renderPage();
    const overviewPanel = await screen.findByRole("tabpanel", { name: tabs.overview });

    await userEvent.click(
      await within(overviewPanel).findByRole("button", { name: "Родина: 1 зв’язок" }),
    );

    const relationshipsPanel = await screen.findByRole("tabpanel", { name: relationshipsTab });
    await waitFor(() => expect(relationshipsPanel).toHaveFocus());
    expect(screen.getByRole("tab", { name: relationshipsTab })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("hands the focus to the relationships panel when the URL hides the focused empty summary of the rail", async () => {
    respondToGroups = () => jsonResponse(makeRelationshipGroupsPage([]));
    const clientWidth = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1000);
    onTestFinished(() => clientWidth.mockRestore());
    const { rerender } = renderWithProviders(pageAt(""));
    await screen.findByText(messages.relationships.summary.empty);
    const create = within(sidebar()).getByRole("button", {
      name: messages.relationships.toolbar.create,
    });

    act(() => create.focus());
    rerender(pageAt("tab=relationships"));

    const relationshipsPanel = await screen.findByRole("tabpanel", {
      name: new RegExp(`^${tabs.relationships}`, "u"),
    });
    await waitFor(() => expect(relationshipsPanel).toHaveFocus());
  });

  it("hands the focus to the books panel when the URL hides the focused book card of the rail", async () => {
    onTestFinished(stubWideLayout());
    respondWith(
      makeCharacterDetails({ appearances: [appearanceIn(firstBook), appearanceIn(secondBook)] }),
    );
    const { rerender } = renderWithProviders(pageAt(`tab=books&bookId=${firstBook.id}`));
    await screen.findByRole("heading", { level: 1, name: "Ґеральт" });
    const bookRow = within(sidebar()).getByRole("button", { name: /Меч призначення/u });

    act(() => bookRow.focus());
    rerender(pageAt("tab=books"));

    await waitFor(() =>
      expect(
        within(sidebar()).queryByRole("heading", {
          name: messages.characters.page.hub.books.navigation.title,
        }),
      ).not.toBeInTheDocument(),
    );
    const booksPanel = screen.getByRole("tabpanel", { name: new RegExp(`^${tabs.books}`, "u") });
    await waitFor(() => expect(booksPanel).toHaveFocus());
  });
});

describe("CharacterDetailsPage rail", () => {
  const hub = messages.characters.page.hub;
  const tabs = messages.characters.facts.tabs;
  const views = messages.relationships.workspace.views;
  const IN_ALL_BOOKS = "5 персонажів · 9 зв’язків";
  const IN_SECOND_BOOK = "2 персонажі · 3 зв’язки";
  const appearancesSection = messages.characters.page.appearancesSection;
  const bookNavigation = hub.books.navigation.title;
  const booksTab = new RegExp(`^${tabs.books}`, "u");

  function railCard(title: string) {
    return within(
      containerOf(
        within(sidebar()).getByRole("heading", { level: 2, name: title }),
        "[data-slot='card']",
      ),
    );
  }

  function railTitles(): string[] {
    return within(sidebar())
      .getAllByRole("heading", { level: 2 })
      .map((heading) => heading.textContent ?? "");
  }

  beforeEach(() => {
    respondWith(
      makeCharacterDetails({ appearances: [appearanceIn(firstBook), appearanceIn(secondBook)] }),
    );
    respondToExploreSummary = () =>
      exploreSummaryOf(
        makeCharacterBookExploreSummary({
          bookId: firstBook.id,
          graph: { canExploreFamilyTree: true, canExplorePerson: true },
          relationships: {
            categoryCounts: makeRelationshipCategoryCounts({ family: 6 }),
            relatedCharacterCount: 4,
            relationshipCount: 6,
          },
        }),
        makeCharacterBookExploreSummary({
          bookId: secondBook.id,
          factsCount: 4,
          graph: { canExploreFamilyTree: false, canExplorePerson: true },
          notesCount: 6,
          relationships: {
            categoryCounts: makeRelationshipCategoryCounts({ romantic: 3 }),
            relatedCharacterCount: 2,
            relationshipCount: 3,
          },
        }),
      );
    respondToGroups = () =>
      jsonResponse(
        makeRelationshipGroupsPage([], {
          categoryCounts: makeRelationshipCategoryCounts({ family: 6, romantic: 3 }),
          relationshipCount: 9,
          totalCount: 5,
        }),
      );
  });

  it.each([
    { search: "tab=facts&factBookId=book-2", tab: tabs.facts, title: hub.relationshipsTitle },
    {
      search: "tab=notes&noteBook=book-2&noteSort=page",
      tab: tabs.notes,
      title: hub.relationshipsTitle,
    },
  ])("counts only the book chosen on the $tab tab and names it", async ({ search, title }) => {
    renderPage(search);

    expect(await screen.findByText(IN_SECOND_BOOK)).toBeInTheDocument();
    expect(railCard(title).getByText(IN_SECOND_BOOK)).toBeInTheDocument();
    expect(railCard(title).getByText(secondBook.title)).toBeInTheDocument();
    expect(screen.queryByText(IN_ALL_BOOKS)).not.toBeInTheDocument();
  });

  it("counts only the opened book in its surroundings without naming the book again", async () => {
    renderPage("tab=books&bookId=book-2");

    expect(await screen.findByText(IN_SECOND_BOOK)).toBeInTheDocument();
    expect(railCard(hub.books.surroundingsTitle).getByText(IN_SECOND_BOOK)).toBeInTheDocument();
    expect(
      railCard(hub.books.surroundingsTitle).queryByText(secondBook.title),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(IN_ALL_BOOKS)).not.toBeInTheDocument();
  });

  it("counts every book on a content tab without a chosen book", async () => {
    renderPage("tab=facts");

    expect(await screen.findByText(IN_ALL_BOOKS)).toBeInTheDocument();
    expect(railCard(hub.relationshipsTitle).getByText(hub.allRelationships)).toBeInTheDocument();
  });

  it("opens only the clicked category in the book of the rail", async () => {
    const lastUrl = showPageLoggingUrl(
      "tab=facts&factBookId=book-2&relQ=ціри&relCat=family&relSort=newest",
    );

    await userEvent.click(await screen.findByRole("button", { name: "Романтика: 3 зв’язки" }));

    await waitFor(() =>
      expect(lastUrl()).toEqual({
        factBookId: "book-2",
        relCat: "romantic",
        relContext: "book-2",
        relSort: "newest",
        tab: "relationships",
      }),
    );
  });

  it("explores only the book of relContext on the relationships tab", async () => {
    renderPage("tab=relationships&relContext=book-2");

    expect(
      await screen.findByRole("link", { name: new RegExp(`^${views.person}`, "u") }),
    ).toHaveAttribute("href", "/books/book-2/characters/graph?characterId=char-1");
    expect(railCard(hub.explore.title).getByText(secondBook.title)).toBeInTheDocument();
    expect(railCard(hub.explore.title).queryByText(views.tree)).not.toBeInTheDocument();
  });

  it.each([
    "tab=relationships&relContext=book-404",
    "tab=facts&factBookId=book-404",
    "tab=notes&noteBook=book-404&noteSort=page",
    "tab=books&bookId=book-404",
  ])("hides the surroundings and the exploration of an unavailable book (%s)", async (search) => {
    renderPage(search);

    const rail = within(await screen.findByRole("complementary", { name: hub.railLabel }));
    expect(rail.getByRole("heading", { name: hub.attitude.title })).toBeInTheDocument();
    expect(rail.queryByRole("heading", { name: hub.relationshipsTitle })).not.toBeInTheDocument();
    expect(rail.queryByRole("heading", { name: hub.explore.title })).not.toBeInTheDocument();
  });

  it.each(["tab=facts", "tab=relationships", "tab=books", "tab=notes"])(
    "shows one rail below the content on the narrow %s",
    async (search) => {
      renderPage(search);

      const panel = await screen.findByRole("tabpanel");
      const rail = screen.getByRole("complementary", { name: hub.railLabel });

      expect(screen.getAllByRole("heading", { name: hub.quickInfo })).toHaveLength(1);
      expect(panel.compareDocumentPosition(rail)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    },
  );

  it("shows the surroundings once in the rail below the opened book on the narrow layout", async () => {
    renderPage("tab=books&bookId=book-2");

    const panel = await screen.findByRole("tabpanel", { name: booksTab });
    const rail = screen.getByRole("complementary", { name: hub.railLabel });

    expect(screen.getAllByRole("heading", { name: hub.books.surroundingsTitle })).toHaveLength(1);
    expect(panel.compareDocumentPosition(rail)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("keeps the blocks inside the narrow overview instead of a rail", async () => {
    renderPage();

    const overviewPanel = within(await screen.findByRole("tabpanel", { name: tabs.overview }));
    expect(overviewPanel.getByRole("heading", { name: hub.quickInfo })).toBeInTheDocument();
    expect(
      overviewPanel.getByRole("heading", { name: hub.relationshipsTitle }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: hub.railLabel })).not.toBeInTheDocument();
  });

  it.each([
    {
      content: "Факти в цій книзі: 4",
      expected: { factBookId: "book-2", tab: "facts" },
    },
    {
      content: "Зв’язки в цій книзі: 3",
      expected: { relContext: "book-2", tab: "relationships" },
    },
    {
      content: "Нотатки в цій книзі: 6",
      expected: { noteBook: "book-2", tab: "notes" },
    },
  ])("opens «$content» from the opened book for that book", async ({ content, expected }) => {
    const lastUrl = showPageLoggingUrl("tab=books&bookId=book-2");

    await userEvent.click(await screen.findByRole("button", { name: content }));

    await waitFor(() => expect(lastUrl()).toEqual(expected));
  });

  it("orders the wide rail of the books list from the quick info to the exploration", async () => {
    onTestFinished(stubWideLayout());
    renderPage("tab=books");

    await screen.findByRole("complementary", { name: hub.railLabel });

    expect(railTitles()).toEqual([
      hub.quickInfo,
      hub.attitude.title,
      hub.relationshipsTitle,
      hub.explore.title,
    ]);
  });

  it("keeps only the book navigation and the surroundings in the wide rail of an opened book", async () => {
    onTestFinished(stubWideLayout());
    renderPage("tab=books&bookId=book-2");

    await screen.findByRole("complementary", { name: hub.railLabel });

    expect(railTitles()).toEqual([bookNavigation, hub.books.surroundingsTitle]);
  });

  it("marks the opened book as the current one in the book navigation of the rail without a caption", async () => {
    onTestFinished(stubWideLayout());
    renderPage("tab=books&bookId=book-2");

    await screen.findByRole("complementary", { name: hub.railLabel });
    const current = railCard(bookNavigation).getByRole("button", { current: true });

    expect(current).toHaveTextContent(secondBook.title);
    expect(current).not.toHaveTextContent(messages.characters.page.currentBook);
  });

  it("keeps the opened book when its own row in the book navigation is clicked", async () => {
    onTestFinished(stubWideLayout());
    const lastUrl = showPageLoggingUrl("tab=books&bookId=book-2");

    await screen.findByRole("complementary", { name: hub.railLabel });
    await userEvent.click(railCard(bookNavigation).getByRole("button", { current: true }));

    expect(lastUrl()).toEqual({});
    expect(railCard(bookNavigation).getByRole("button", { current: true })).toHaveTextContent(
      secondBook.title,
    );
  });

  it("opens another book from its row in the book navigation of the rail", async () => {
    onTestFinished(stubWideLayout());
    const lastUrl = showPageLoggingUrl("tab=books&bookId=book-2");

    await screen.findByRole("complementary", { name: hub.railLabel });
    await userEvent.click(
      railCard(bookNavigation).getByRole("button", { name: new RegExp(firstBook.title, "u") }),
    );

    await waitFor(() => expect(lastUrl()).toEqual({ bookId: "book-1", tab: "books" }));
    expect(
      await railCard(bookNavigation).findByRole("button", {
        current: true,
        name: new RegExp(firstBook.title, "u"),
      }),
    ).toBeInTheDocument();
  });

  it("focuses the title of the book opened from the book navigation of the rail", async () => {
    onTestFinished(stubWideLayout());
    const lastUrl = showPageLoggingUrl("tab=books&bookId=book-2");

    await screen.findByRole("complementary", { name: hub.railLabel });
    await userEvent.click(
      railCard(bookNavigation).getByRole("button", { name: new RegExp(firstBook.title, "u") }),
    );

    await waitFor(() => expect(lastUrl()).toEqual({ bookId: "book-1", tab: "books" }));
    const booksPanel = screen.getByRole("tabpanel", { name: booksTab });
    const heading = await within(booksPanel).findByRole("heading", {
      level: 2,
      name: firstBook.title,
    });
    await waitFor(() => expect(heading).toHaveFocus());
  });

  it("returns from an opened book to the list through all books of the navigation and keeps the impressions filter", async () => {
    onTestFinished(stubWideLayout());
    const titles = ["Книга 1", "Книга 2", "Книга 3", "Книга 4", "Книга 5"];
    respondWith(
      makeCharacterDetails({
        appearances: [
          appearanceIn(bookOf("book-1", "Книга 1")),
          appearanceIn(bookOf("book-2", "Книга 2"), { personalImpression: "Чесний" }),
          appearanceIn(bookOf("book-3", "Книга 3")),
          appearanceIn(bookOf("book-4", "Книга 4"), { personalImpression: "Втомлений" }),
          appearanceIn(bookOf("book-5", "Книга 5")),
        ],
      }),
    );
    const lastUrl = showPageLoggingUrl("tab=books&bookId=book-1&impressions=with");

    await screen.findByRole("complementary", { name: hub.railLabel });
    await userEvent.click(railCard(bookNavigation).getByRole("button", { name: /^Усі 5 книг/u }));

    const booksPanel = screen.getByRole("tabpanel", { name: booksTab });
    await waitFor(() => expect(bookTitlesIn(booksPanel, titles)).toEqual(["Книга 2", "Книга 4"]));
    expect(lastUrl()).toEqual({ impressions: "with", tab: "books" });
  });

  it.each([
    {
      left: "a book filtered out of the list",
      listed: [secondBook.title],
      search: "tab=books&bookId=book-1&impressions=with",
    },
    {
      left: "a book the character is not in",
      listed: [secondBook.title, firstBook.title],
      search: "tab=books&bookId=book-404",
    },
  ])("focuses the books panel once the reader returns from $left", async ({ listed, search }) => {
    respondWith(
      makeCharacterDetails({
        appearances: [
          appearanceIn(firstBook),
          appearanceIn(secondBook, { personalImpression: "Чесний" }),
        ],
      }),
    );
    renderPage(search);

    await userEvent.click(await screen.findByRole("button", { name: hub.books.back }));

    const booksPanel = screen.getByRole("tabpanel", { name: booksTab });
    await waitFor(() =>
      expect(bookTitlesIn(booksPanel, [firstBook.title, secondBook.title])).toEqual(listed),
    );
    await waitFor(() => expect(booksPanel).toHaveFocus());
  });

  it("shows the surroundings of the only book without a book navigation on the wide books tab", async () => {
    onTestFinished(stubWideLayout());
    respondWith(makeCharacterDetails({ appearances: [appearanceIn(firstBook)] }));
    renderPage("tab=books");

    await screen.findByRole("complementary", { name: hub.railLabel });

    expect(railTitles()).toEqual([hub.books.surroundingsTitle]);
  });

  it("offers no surroundings, exploration or book actions for a book the character is missing from", async () => {
    onTestFinished(stubWideLayout());
    renderPage("tab=books&bookId=book-404");

    await screen.findByRole("heading", { name: messages.characters.page.unavailableTitle });
    const rail = within(sidebar());

    expect(rail.queryByRole("heading", { name: hub.relationshipsTitle })).not.toBeInTheDocument();
    expect(
      rail.queryByRole("heading", { name: hub.books.surroundingsTitle }),
    ).not.toBeInTheDocument();
    expect(rail.queryByRole("heading", { name: hub.explore.title })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: hub.books.actions.menu })).not.toBeInTheDocument();
  });

  it("keeps the book navigation out of the narrow rail of an opened book", async () => {
    renderPage("tab=books&bookId=book-2");

    const rail = await screen.findByRole("complementary", { name: hub.railLabel });

    expect(within(rail).queryByRole("heading", { name: bookNavigation })).not.toBeInTheDocument();
    expect(railTitles()).toEqual([hub.books.surroundingsTitle]);
  });

  it.each(["tab=facts", "tab=notes"])("keeps every rail block on the wide %s", async (search) => {
    onTestFinished(stubWideLayout());
    renderPage(search);

    await screen.findByRole("complementary", { name: hub.railLabel });

    expect(railTitles()).toEqual([
      hub.quickInfo,
      hub.attitude.title,
      appearancesSection,
      hub.relationshipsTitle,
      hub.explore.title,
    ]);
  });

  it("sends to the characters of the book from the empty surroundings of a book with no other character", async () => {
    onTestFinished(stubWideLayout());
    respondToExploreSummary = () =>
      exploreSummaryOf(makeCharacterBookExploreSummary({ bookId: secondBook.id }));
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) =>
      BOOK_CHARACTER_SUMMARY_PATH.test(new URL(String(input), "http://localhost").pathname)
        ? Promise.resolve(
            jsonResponse(
              makeBookCharacterSummary({ bookId: secondBook.id, totalVisibleCharacters: 1 }),
            ),
          )
        : respondToFetch(input, init),
    );
    renderPage("tab=books&bookId=book-2");

    await screen.findByRole("complementary", { name: hub.railLabel });

    expect(
      await railCard(hub.books.surroundingsTitle).findByRole("link", {
        name: messages.relationships.workspace.guided.toCharacters,
      }),
    ).toHaveAttribute("href", "/books/book-2?tab=characters");
    expect(
      railCard(hub.books.surroundingsTitle).queryByRole("button", {
        name: messages.relationships.toolbar.create,
      }),
    ).not.toBeInTheDocument();
  });

  it("offers to create a relationship from the empty surroundings of a book with another character", async () => {
    onTestFinished(stubWideLayout());
    respondToExploreSummary = () =>
      exploreSummaryOf(makeCharacterBookExploreSummary({ bookId: secondBook.id }));
    renderPage("tab=books&bookId=book-2");

    await screen.findByRole("complementary", { name: hub.railLabel });

    expect(
      await railCard(hub.books.surroundingsTitle).findByRole("button", {
        name: messages.relationships.toolbar.create,
      }),
    ).toBeInTheDocument();
    expect(
      railCard(hub.books.surroundingsTitle).queryByRole("link", {
        name: messages.relationships.workspace.guided.toCharacters,
      }),
    ).not.toBeInTheDocument();
  });

  it("offers neither the create button nor the guide while the characters of the book are counted", async () => {
    onTestFinished(stubWideLayout());
    respondToExploreSummary = () =>
      exploreSummaryOf(makeCharacterBookExploreSummary({ bookId: secondBook.id }));
    let releaseSummary: () => void = () => undefined;
    const summaryCounted = new Promise<void>((resolve) => {
      releaseSummary = resolve;
    });
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) =>
      BOOK_CHARACTER_SUMMARY_PATH.test(new URL(String(input), "http://localhost").pathname)
        ? summaryCounted.then(() =>
            jsonResponse(
              makeBookCharacterSummary({ bookId: secondBook.id, totalVisibleCharacters: 1 }),
            ),
          )
        : respondToFetch(input, init),
    );
    renderPage("tab=books&bookId=book-2");

    await screen.findByRole("complementary", { name: hub.railLabel });
    await railCard(hub.books.surroundingsTitle).findByText(
      messages.relationships.summary.emptyInBook,
    );

    expect(
      railCard(hub.books.surroundingsTitle).queryByRole("button", {
        name: messages.relationships.toolbar.create,
      }),
    ).not.toBeInTheDocument();
    expect(
      railCard(hub.books.surroundingsTitle).queryByRole("link", {
        name: messages.relationships.workspace.guided.toCharacters,
      }),
    ).not.toBeInTheDocument();

    await act(async () => releaseSummary());

    expect(
      await railCard(hub.books.surroundingsTitle).findByRole("link", {
        name: messages.relationships.workspace.guided.toCharacters,
      }),
    ).toBeInTheDocument();
  });

  it("offers to create a relationship from the empty surroundings when the characters of the book fail to load", async () => {
    onTestFinished(stubWideLayout());
    respondToExploreSummary = () =>
      exploreSummaryOf(makeCharacterBookExploreSummary({ bookId: secondBook.id }));
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) =>
      BOOK_CHARACTER_SUMMARY_PATH.test(new URL(String(input), "http://localhost").pathname)
        ? Promise.resolve(jsonResponse({ message: "boom" }, 500))
        : respondToFetch(input, init),
    );
    renderPage("tab=books&bookId=book-2");

    await screen.findByRole("complementary", { name: hub.railLabel });

    expect(
      await railCard(hub.books.surroundingsTitle).findByRole("button", {
        name: messages.relationships.toolbar.create,
      }),
    ).toBeInTheDocument();
    expect(
      railCard(hub.books.surroundingsTitle).queryByRole("link", {
        name: messages.relationships.workspace.guided.toCharacters,
      }),
    ).not.toBeInTheDocument();
  });
});

describe("CharacterDetailsPage hero counters", () => {
  const tabs = messages.characters.facts.tabs;
  const stats = messages.characters.page.hub.stats;
  const circleTitle = messages.characters.page.hub.relationshipsTitle;
  const familyGroup = {
    counterpart: makeRelationshipParticipant(RELATIONSHIP_FIXTURE.ciri),
    relationships: [makeRelationshipListItem()],
  };

  function counters(): HTMLElement {
    return screen.getByRole("list", { name: stats.label });
  }

  beforeEach(() => {
    respondToGroups = () => jsonResponse(makeRelationshipGroupsPage([familyGroup]));
  });

  it("shows five counters: books, facts, characters, relationships and notes", async () => {
    renderPage();

    await screen.findByRole("button", { name: "1 зв’язок" });
    await screen.findByRole("button", { name: "0 нотаток" });

    expect(within(counters()).getAllByRole("listitem")).toHaveLength(5);
    expect(
      within(counters())
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(["1 книга", "0 фактів", "1 персонаж", "1 зв’язок", "0 нотаток"]);
  });

  it("counts every fact of the character while the facts tab filters one book", async () => {
    respondWith(
      makeCharacterDetails({ appearances: [appearanceIn(firstBook), appearanceIn(secondBook)] }),
    );
    respondToFacts = (url) =>
      url.searchParams.has("bookId") || url.searchParams.has("q")
        ? jsonResponse(pageOf([aggregateFact(1, firstBook)], 2))
        : jsonResponse(pageOf([aggregateFact(1, firstBook), aggregateFact(2, secondBook)], 5));
    renderPage("tab=facts&factBookId=book-1&q=меч");

    expect(await screen.findByRole("button", { name: "5 фактів" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: new RegExp(`^${tabs.facts}`, "u") })).toHaveTextContent(
      "5",
    );
  });

  it("opens every fact from the facts counter, drops the search and the book filter and focuses the panel", async () => {
    const lastUrl = showPageLoggingUrl("tab=facts&factBookId=book-1&q=ціри");

    await userEvent.click(await screen.findByRole("button", { name: "0 фактів" }));

    const factsPanel = screen.getByRole("tabpanel", { name: new RegExp(`^${tabs.facts}`, "u") });
    await waitFor(() => expect(factsPanel).toHaveFocus());
    expect(lastUrl()).toEqual({ tab: "facts" });
  });

  it("opens a fresh books list from the books counter of an opened book", async () => {
    respondWith(
      makeCharacterDetails({ appearances: [appearanceIn(firstBook), appearanceIn(secondBook)] }),
    );
    const lastUrl = showPageLoggingUrl("tab=books&bookId=book-2&impressions=with");

    await userEvent.click(await screen.findByRole("button", { name: "2 книги" }));

    await waitFor(() => expect(lastUrl()).toEqual({ tab: "books" }));
    const booksPanel = screen.getByRole("tabpanel", { name: new RegExp(`^${tabs.books}`, "u") });
    await waitFor(() =>
      expect(bookTitlesIn(booksPanel, [firstBook.title, secondBook.title])).toEqual([
        "Меч призначення",
        "Останнє бажання",
      ]),
    );
  });

  it.each(["1 персонаж", "1 зв’язок"])(
    "opens the whole global relationship list from the %s counter and keeps only the sort",
    async (counter) => {
      const lastUrl = showPageLoggingUrl(
        "relContext=book-1&relQ=ціри&relCat=romantic&relCanon=true&relSort=newest",
      );

      await userEvent.click(await screen.findByRole("button", { name: counter }));

      const relationshipsPanel = await screen.findByRole("tabpanel", {
        name: new RegExp(`^${tabs.relationships}`, "u"),
      });
      await waitFor(() => expect(relationshipsPanel).toHaveFocus());
      expect(lastUrl()).toEqual({ relSort: "newest", tab: "relationships" });
    },
  );

  it("describes each counter with what it counts", async () => {
    renderPage();

    const relationships = await screen.findByRole("button", { name: "1 зв’язок" });

    expect(relationships).toHaveAccessibleDescription(stats.hints.relationshipsGlobal);
    expect(await screen.findByRole("button", { name: "0 фактів" })).toHaveAccessibleDescription(
      stats.hints.facts,
    );
    expect(await screen.findByRole("button", { name: "0 нотаток" })).toHaveAccessibleDescription(
      stats.hints.notes,
    );
  });

  it.each<{ name: string; respond: () => void }>([
    {
      name: `${messages.common.loading} ${stats.unknown.facts}`,
      respond: () => {
        fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) =>
          new URL(String(input), "http://localhost").pathname === STUBBED_ROUTES.facts
            ? new Promise<Response>(() => undefined)
            : respondToFetch(input, init),
        );
      },
    },
    {
      name: `— ${stats.unavailable.facts}`,
      respond: () => {
        respondToFacts = () => jsonResponse({ message: "boom" }, 500);
      },
    },
    {
      name: "0 фактів",
      respond: () => undefined,
    },
  ])("tells the facts counter $name apart from the other states", async ({ name, respond }) => {
    respond();
    renderPage();

    expect(await screen.findByRole("button", { name })).toBeInTheDocument();
  });

  it("marks the relationship and notes counters as unavailable when their requests fail", async () => {
    respondToGroups = () => jsonResponse({ message: "boom" }, 500);
    respondToNotes = () => jsonResponse({ message: "boom" }, 500);
    renderPage();

    expect(
      await screen.findByRole("button", { name: `— ${stats.unavailable.characters}` }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: `— ${stats.unavailable.relationships}` }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: `— ${stats.unavailable.notes}` }),
    ).toBeInTheDocument();
  });

  it("tells why a character without books has no facts and offers no facts or notes counter to click", async () => {
    respondWith(makeCharacterDetails({ appearances: [] }));
    renderPage();

    const list = await screen.findByRole("list", { name: stats.label });

    expect(within(list).queryByRole("button", { name: /фактів/u })).not.toBeInTheDocument();
    expect(within(list).queryByRole("button", { name: /нотаток/u })).not.toBeInTheDocument();
    expect(
      within(list).getByText(/Персонаж ще не має книжкових представлень/u),
    ).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.filter(
        ([input]) => new URL(String(input), "http://localhost").pathname === STUBBED_ROUTES.notes,
      ),
    ).toEqual([]);
  });

  it.each([
    { search: "", showsCircle: true },
    { search: "tab=facts", showsCircle: true },
    { search: "tab=notes", showsCircle: true },
    { search: "tab=relationships", showsCircle: false },
  ])(
    "keeps the wide rail on $search and shows the character’s circle: $showsCircle",
    async ({ search, showsCircle }) => {
      onTestFinished(stubWideLayout());
      renderPage(search);

      const rail = await screen.findByRole("complementary", { name: "Довідка про персонажа" });

      expect(within(rail).getByRole("heading", { name: "Моє ставлення" })).toBeInTheDocument();
      expect(within(rail).queryByRole("heading", { name: circleTitle }) !== null).toBe(showsCircle);
    },
  );
});

describe("CharacterDetailsPage notes", () => {
  const notesTab = new RegExp(`^${messages.characters.facts.tabs.notes}`, "u");

  function notesRequests(): URLSearchParams[] {
    return fetchMock.mock.calls
      .map(([input]) => new URL(String(input), "http://localhost"))
      .filter((url) => url.pathname === STUBBED_ROUTES.notes)
      .map((url) => url.searchParams);
  }

  beforeEach(() => {
    respondToNotes = () =>
      jsonResponse(
        pageOf(
          ["note-1", "note-2", "note-3"].map((id) => makeBookNote({ id, text: `Нотатка ${id}` })),
          14,
        ),
      );
  });

  it("shows the notes total of the API in the hero and the notes tab", async () => {
    renderPage();

    expect(await screen.findByRole("button", { name: "14 нотаток" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: notesTab })).toHaveTextContent("14");
  });

  it("previews the notes of the character without asking for reader-safe ones only", async () => {
    renderPage();

    await screen.findByRole("button", { name: "14 нотаток" });

    expect(notesRequests()[0]?.get("contextCharacterId")).toBe("char-1");
    expect(notesRequests().filter((query) => query.has("readerSafe"))).toEqual([]);
  });

  it("lists every note as soon as the notes tab opens and keeps the total in the hero", async () => {
    renderPage("tab=notes");

    const notesPanel = within(await screen.findByRole("tabpanel", { name: notesTab }));
    expect(await notesPanel.findByText("Нотатка note-1")).toBeInTheDocument();
    expect(notesPanel.getByText("Нотатка note-3")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "14 нотаток" })).toBeInTheDocument();
  });
});
