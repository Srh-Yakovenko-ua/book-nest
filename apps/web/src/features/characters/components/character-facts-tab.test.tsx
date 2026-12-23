import "@testing-library/jest-dom/vitest";
import type { BookCharacterView, CharacterAggregateFactView, Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { NuqsTestingAdapter, type OnUrlUpdateFunction } from "nuqs/adapters/testing";
import { act } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeBookDetailsView } from "@/features/books/components/book-details.fixtures";
import messages from "@/messages/uk.json";
import {
  createTestQueryClient,
  mockIntersectionObserver,
  renderWithProviders,
  screen,
  userEvent,
  waitFor,
  within,
} from "@/test-utils";

import { resolveCharacterBookContext } from "../model/character-book-context";
import {
  makeBookCharacterView,
  makeCharacterAppearanceBook,
  makeCharacterFact,
} from "../model/characters.fixtures";
import { useCharacterHubNavigation } from "../model/use-character-hub-navigation";
import { CharacterFactsTab } from "./character-facts-tab";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), warning: vi.fn() }),
}));

type FactBook = { id: string; title: string };

type FactsHarnessProps = {
  appearances: BookCharacterView[];
  characterTotal: Nullable<number>;
  onOpenBooks: () => void;
  unfilteredTotal: Nullable<number>;
};

type SaveRequest = { body: unknown; method: string; path: string };

const viewport = mockIntersectionObserver();

const copy = messages.characters.facts;
const hubCopy = messages.characters.page.hub;
const collectionCopy = messages.common.collection;

const PATHS = {
  aggregate: "/api/characters/char-1/facts",
  book: /^\/api\/books\/[^/]+$/,
  bookFacts: /^\/api\/books\/[^/]+\/characters\/char-1\/facts$/,
  chapters: /^\/api\/books\/[^/]+\/chapters$/,
  fact: /^\/api\/books\/[^/]+\/characters\/char-1\/facts\/[^/]+$/,
} as const;

const FIRST_BOOK: FactBook = {
  id: "5d3b8a51-6f0e-4c2a-9b7d-1e2f3a4b5c6d",
  title: "Останнє бажання",
};
const SECOND_BOOK: FactBook = {
  id: "7a1c2e3f-4b5d-4e6f-8a9b-0c1d2e3f4a5b",
  title: "Меч призначення",
};

const UNLINKED_BOOK_ID = "9c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f";

const silverSword = factIn(FIRST_BOOK, "fact-1", "Срібний меч");
const wolfMedallion = factIn(FIRST_BOOK, "fact-2", "Медальйон школи Вовка");
const roach = factIn(SECOND_BOOK, "fact-3", "Плотва");
const createdFact = makeCharacterFact({ id: "fact-5", text: "Нова кобила.", title: "Плотва II" });

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let aggregateRequests: Record<string, string>[];
let respondToAggregate: (query: Record<string, string>) => Promise<Response>;
let saveRequests: SaveRequest[];
let storedFacts: CharacterAggregateFactView[];

async function addFactInBook(bookTitle: string) {
  await userEvent.click(await screen.findByRole("button", { name: copy.add }));
  const form = await screen.findByRole("dialog", { name: copy.form.createTitle });
  await userEvent.click(within(form).getByRole("combobox", { name: copy.form.book }));
  await userEvent.click(await screen.findByRole("option", { name: bookTitle }));
  await userEvent.type(within(form).getByRole("textbox", { name: copy.form.title }), "Плотва II");
  await userEvent.type(within(form).getByRole("textbox", { name: copy.form.text }), "Нова кобила.");
  await userEvent.click(within(form).getByRole("button", { name: copy.form.submitCreate }));
}

function appearanceIn(book: FactBook): BookCharacterView {
  return makeBookCharacterView({
    book: makeCharacterAppearanceBook(book),
    bookId: book.id,
    id: `appearance-${book.id}`,
  });
}

function factIn(book: FactBook, id: string, title: string): CharacterAggregateFactView {
  return {
    ...makeCharacterFact({ chapter: null, id, page: null, text: `Опис: ${title}.`, title }),
    book,
  };
}

function factsPage(
  items: CharacterAggregateFactView[],
  { page = 1, pagesCount = 1, totalCount = items.length } = {},
): Response {
  return jsonResponse({ items, page, pagesCount, pageSize: 20, totalCount });
}

function FactsTabHarness({
  appearances,
  characterTotal,
  onOpenBooks,
  unfilteredTotal,
}: FactsHarnessProps) {
  const navigation = useCharacterHubNavigation(appearances);
  return (
    <CharacterFactsTab
      appearances={appearances}
      characterId="char-1"
      characterTotal={characterTotal}
      context={resolveCharacterBookContext({
        appearances,
        bookId: navigation.location.factBookId,
        withoutSelection: "onlyBook",
      })}
      onOpenBooks={onOpenBooks}
      onRecover={() => navigation.recoverContext("facts")}
      onSelectBook={(bookId) => navigation.selectContextBook({ bookId, tab: "facts" })}
      unfilteredTotal={unfilteredTotal}
    />
  );
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function pause(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function pickContextBook(title: string) {
  await userEvent.click(await screen.findByRole("combobox", { name: hubCopy.bookContext.label }));
  await userEvent.click(await screen.findByRole("option", { name: title }));
}

function renderTab({
  appearances = [appearanceIn(FIRST_BOOK), appearanceIn(SECOND_BOOK)],
  characterTotal = null,
  onUrlUpdate,
  search = "",
  unfilteredTotal = null,
}: {
  appearances?: BookCharacterView[];
  characterTotal?: Nullable<number>;
  onUrlUpdate?: OnUrlUpdateFunction;
  search?: string;
  unfilteredTotal?: Nullable<number>;
} = {}) {
  const onOpenBooks = vi.fn();
  const view = renderWithProviders(
    <NuqsTestingAdapter hasMemory onUrlUpdate={onUrlUpdate} searchParams={search}>
      <FactsTabHarness
        appearances={appearances}
        characterTotal={characterTotal}
        onOpenBooks={onOpenBooks}
        unfilteredTotal={unfilteredTotal}
      />
    </NuqsTestingAdapter>,
    { queryClient: createTestQueryClient({ staleTime: Infinity }) },
  );
  return { onOpenBooks, queryClient: view.queryClient };
}

function requestedPages(): string[] {
  return aggregateRequests.map((query) => query.pageNumber ?? "");
}

function respondFromStoredFacts(query: Record<string, string>): Promise<Response> {
  const search = (query.q ?? "").toLowerCase();
  const items = storedFacts.filter(
    (fact) =>
      (query.bookId === undefined || fact.book.id === query.bookId) &&
      fact.title.toLowerCase().includes(search),
  );
  return Promise.resolve(factsPage(items));
}

function respondToFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(String(input), "http://localhost");
  const method = init?.method ?? "GET";
  if (method === "GET" && url.pathname === PATHS.aggregate) {
    const query = Object.fromEntries(url.searchParams);
    aggregateRequests.push(query);
    return respondToAggregate(query);
  }
  if (method === "GET" && PATHS.book.test(url.pathname)) {
    return Promise.resolve(jsonResponse(makeBookDetailsView({ pagesCount: 336 })));
  }
  if (method === "GET" && PATHS.chapters.test(url.pathname)) {
    return Promise.resolve(jsonResponse({ chapters: [] }));
  }
  const isSave =
    (method === "POST" && PATHS.bookFacts.test(url.pathname)) ||
    (method === "PATCH" && PATHS.fact.test(url.pathname));
  if (isSave) {
    saveRequests.push({ body: JSON.parse(String(init?.body)), method, path: url.pathname });
    return Promise.resolve(jsonResponse(method === "POST" ? createdFact : roach, 201));
  }
  return Promise.reject(new Error(`unexpected ${method} ${url.pathname}`));
}

function respondWithTwoPages(secondPage: () => Response) {
  respondToAggregate = (query) =>
    Promise.resolve(
      query.pageNumber === "1"
        ? factsPage([silverSword, wolfMedallion], { pagesCount: 2, totalCount: 3 })
        : secondPage(),
    );
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  aggregateRequests = [];
  saveRequests = [];
  storedFacts = [silverSword, wolfMedallion, roach];
  respondToAggregate = respondFromStoredFacts;

  fetchMock.mockReset();
  fetchMock.mockImplementation(respondToFetch);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("CharacterFactsTab without books", () => {
  it("explains that facts need a book and requests no facts", async () => {
    renderTab({ appearances: [] });

    expect(
      await screen.findByRole("heading", { name: copy.noAppearances.title }),
    ).toBeInTheDocument();
    expect(aggregateRequests).toEqual([]);
  });

  it("opens the books tab from the empty state", async () => {
    const { onOpenBooks } = renderTab({ appearances: [] });

    await userEvent.click(screen.getByRole("button", { name: copy.noAppearances.action }));

    expect(onOpenBooks).toHaveBeenCalledTimes(1);
  });
});

describe("CharacterFactsTab book scope", () => {
  it("names the only book and offers no book select", async () => {
    storedFacts = [];
    renderTab({ appearances: [appearanceIn(FIRST_BOOK)] });

    await screen.findByRole("heading", { name: copy.empty.bookTitle });

    expect(screen.getByText("Останнє бажання")).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("asks for the facts of the only book", async () => {
    renderTab({ appearances: [appearanceIn(FIRST_BOOK)] });

    await screen.findByRole("heading", { level: 3, name: "Срібний меч" });

    expect(aggregateRequests).toEqual([{ bookId: FIRST_BOOK.id, pageNumber: "1", pageSize: "20" }]);
  });

  it("asks for the facts of every book when none of several is chosen", async () => {
    renderTab();

    await screen.findByRole("heading", { level: 3, name: "Срібний меч" });

    expect(aggregateRequests).toEqual([{ pageNumber: "1", pageSize: "20" }]);
  });

  it("lists the facts of every book with the source of each", async () => {
    renderTab();

    await screen.findByRole("heading", { level: 3, name: "Плотва" });
    const roachCard = screen
      .getAllByRole("article")
      .find((article) => within(article).queryByRole("heading", { name: "Плотва" }) !== null);

    expect(screen.getAllByRole("article")).toHaveLength(3);
    expect(roachCard).toHaveTextContent("Меч призначення");
  });

  it("offers all books and each book of the character in the select", async () => {
    renderTab();

    await userEvent.click(await screen.findByRole("combobox", { name: hubCopy.bookContext.label }));

    expect((await screen.findAllByRole("option")).map((option) => option.textContent)).toEqual([
      hubCopy.bookContext.all,
      "Останнє бажання",
      "Меч призначення",
    ]);
  });

  it("M08 W62 explains the book context right after the book select", async () => {
    renderTab();

    const select = await screen.findByRole("combobox", { name: hubCopy.bookContext.label });
    const help = screen.getByText(copy.contextHelp);

    expect(select.compareDocumentPosition(help)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("narrows the list to the picked book and writes it into the URL", async () => {
    const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
    renderTab({ onUrlUpdate });
    await screen.findByRole("heading", { level: 3, name: "Срібний меч" });

    await pickContextBook("Меч призначення");

    await waitFor(() =>
      expect(
        screen.queryByRole("heading", { level: 3, name: "Срібний меч" }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("heading", { level: 3, name: "Плотва" })).toBeInTheDocument();
    expect(aggregateRequests.at(-1)).toEqual({
      bookId: SECOND_BOOK.id,
      pageNumber: "1",
      pageSize: "20",
    });
    expect(onUrlUpdate.mock.lastCall?.[0].searchParams.get("factBookId")).toBe(SECOND_BOOK.id);
  });

  it("clears the search when a book is chosen", async () => {
    const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
    renderTab({ onUrlUpdate, search: "q=меч" });
    await screen.findByRole("heading", { level: 3, name: "Срібний меч" });

    await pickContextBook("Меч призначення");

    expect(await screen.findByRole("heading", { level: 3, name: "Плотва" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: copy.search.label })).toHaveValue("");
    expect(aggregateRequests.at(-1)).toEqual({
      bookId: SECOND_BOOK.id,
      pageNumber: "1",
      pageSize: "20",
    });
    await waitFor(() => expect(onUrlUpdate.mock.lastCall?.[0].searchParams.has("q")).toBe(false));
  });

  it("keeps focus on the select after a book is chosen", async () => {
    renderTab({ search: "q=меч" });
    await screen.findByRole("heading", { level: 3, name: "Срібний меч" });

    await pickContextBook("Меч призначення");
    await screen.findByRole("heading", { level: 3, name: "Плотва" });

    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: hubCopy.bookContext.label })).toHaveFocus(),
    );
  });

  it("opens in the book named in the URL", async () => {
    renderTab({ search: `factBookId=${SECOND_BOOK.id}` });

    expect(await screen.findByRole("heading", { level: 3, name: "Плотва" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: hubCopy.bookContext.label })).toHaveTextContent(
      "Меч призначення",
    );
    expect(aggregateRequests).toEqual([
      { bookId: SECOND_BOOK.id, pageNumber: "1", pageSize: "20" },
    ]);
  });

  it.each([
    { books: [FIRST_BOOK], scope: "the only book", search: "" },
    {
      books: [FIRST_BOOK, SECOND_BOOK],
      scope: "the chosen book",
      search: `factBookId=${FIRST_BOOK.id}`,
    },
  ])("lists every fact of $scope at once without a reveal", async ({ books, search }) => {
    renderTab({ appearances: books.map((book) => appearanceIn(book)), search });

    expect(
      await screen.findByRole("heading", { level: 3, name: "Срібний меч" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 3, name: "Медальйон школи Вовка" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Показати всі/u })).not.toBeInTheDocument();
  });
});

describe("CharacterFactsTab with a book the character no longer belongs to", () => {
  it.each([
    { books: [FIRST_BOOK, SECOND_BOOK], name: "several books" },
    { books: [FIRST_BOOK], name: "exactly one book" },
  ])("offers recovery and requests no facts for a character in $name", async ({ books }) => {
    renderTab({
      appearances: books.map((book) => appearanceIn(book)),
      search: `factBookId=${UNLINKED_BOOK_ID}&q=меч`,
    });

    expect(
      await screen.findByRole("heading", { level: 2, name: hubCopy.factsHeading }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 3, name: hubCopy.contextRecovery.title }),
    ).toBeInTheDocument();
    await pause(50);
    expect(aggregateRequests).toEqual([]);
  });

  it.each([
    {
      books: [FIRST_BOOK, SECOND_BOOK],
      expected: { pageNumber: "1", pageSize: "20" },
      name: "the facts of every book",
    },
    {
      books: [FIRST_BOOK],
      expected: { bookId: FIRST_BOOK.id, pageNumber: "1", pageSize: "20" },
      name: "the facts of the only book",
    },
  ])("recovers to $name", async ({ books, expected }) => {
    renderTab({
      appearances: books.map((book) => appearanceIn(book)),
      search: `factBookId=${UNLINKED_BOOK_ID}`,
    });

    await userEvent.click(
      screen.getByRole("button", { name: hubCopy.contextRecovery.showAllBooks }),
    );

    expect(
      await screen.findByRole("heading", { level: 3, name: "Срібний меч" }),
    ).toBeInTheDocument();
    expect(aggregateRequests).toEqual([expected]);
  });
});

describe("CharacterFactsTab in a book without facts", () => {
  it("offers every book only when the character is known to have facts elsewhere", async () => {
    storedFacts = [silverSword];
    renderTab({ characterTotal: null, search: `factBookId=${SECOND_BOOK.id}` });

    await screen.findByRole("heading", { name: copy.empty.bookTitle });

    expect(
      screen.queryByRole("button", { name: hubCopy.contextRecovery.showAllBooks }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: copy.add })).toHaveLength(1);
  });

  it("switches only the facts scope to every book and moves focus to the heading", async () => {
    const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
    storedFacts = [silverSword];
    renderTab({ characterTotal: 1, onUrlUpdate, search: `factBookId=${SECOND_BOOK.id}` });
    await screen.findByRole("heading", { name: copy.empty.bookTitle });

    await userEvent.click(
      screen.getByRole("button", { name: hubCopy.contextRecovery.showAllBooks }),
    );

    expect(
      await screen.findByRole("heading", { level: 3, name: "Срібний меч" }),
    ).toBeInTheDocument();
    expect(aggregateRequests.at(-1)).toEqual({ pageNumber: "1", pageSize: "20" });
    expect(onUrlUpdate.mock.lastCall?.[0].searchParams.has("factBookId")).toBe(false);
    expect(screen.getByRole("heading", { level: 2, name: hubCopy.factsHeading })).toHaveFocus();
    expect(screen.getByRole("combobox", { name: hubCopy.bookContext.label })).toHaveTextContent(
      hubCopy.bookContext.all,
    );
  });
});

describe("CharacterFactsTab editing and creating", () => {
  it("saves an edit through the book the fact belongs to", async () => {
    renderTab();
    await userEvent.click(await screen.findByRole("button", { name: "Дії з фактом «Плотва»" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: copy.card.edit }));
    const form = await screen.findByRole("dialog", { name: copy.form.editTitle });

    await userEvent.type(within(form).getByRole("textbox", { name: copy.form.title }), " II");
    await userEvent.click(within(form).getByRole("button", { name: messages.common.form.save }));

    await waitFor(() => expect(saveRequests).toHaveLength(1));
    expect(saveRequests[0]).toMatchObject({
      method: "PATCH",
      path: `/api/books/${SECOND_BOOK.id}/characters/char-1/facts/fact-3`,
    });
  });

  it("names the book of the fact in the edit form", async () => {
    renderTab();
    await userEvent.click(await screen.findByRole("button", { name: "Дії з фактом «Плотва»" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: copy.card.edit }));

    const form = await screen.findByRole("dialog", { name: copy.form.editTitle });

    expect(within(form).getByText("Книга: Меч призначення")).toBeInTheDocument();
  });

  it("prefills the chosen book for a new fact", async () => {
    renderTab({ search: `factBookId=${SECOND_BOOK.id}` });
    await screen.findByRole("heading", { level: 3, name: "Плотва" });

    await userEvent.click(screen.getByRole("button", { name: copy.add }));

    const form = await screen.findByRole("dialog", { name: copy.form.createTitle });
    expect(within(form).getByText("Книга: Меч призначення")).toBeInTheDocument();
    expect(within(form).queryByRole("combobox", { name: copy.form.book })).not.toBeInTheDocument();
  });

  it("creates the fact in the book picked in the form", async () => {
    renderTab();
    await screen.findByRole("heading", { level: 3, name: "Срібний меч" });

    await addFactInBook("Меч призначення");

    await waitFor(() => expect(saveRequests).toHaveLength(1));
    expect(saveRequests[0]).toEqual({
      body: { chapter: null, page: null, text: "Нова кобила.", title: "Плотва II" },
      method: "POST",
      path: `/api/books/${SECOND_BOOK.id}/characters/char-1/facts`,
    });
  });

  it("lists a created fact and confirms it with one plain toast", async () => {
    renderTab();
    await screen.findByRole("heading", { level: 3, name: "Срібний меч" });
    storedFacts = [...storedFacts, { ...createdFact, book: SECOND_BOOK }];

    await addFactInBook("Меч призначення");

    expect(await screen.findByRole("heading", { level: 3, name: "Плотва II" })).toBeInTheDocument();
    expect(vi.mocked(toast.success).mock.calls).toEqual([[copy.toast.created]]);
  });

  it("confirms a created fact with the same plain toast when the active search leaves it out", async () => {
    renderTab({ search: "q=меч" });
    await screen.findByRole("heading", { level: 3, name: "Срібний меч" });
    storedFacts = [...storedFacts, { ...createdFact, book: SECOND_BOOK }];

    await addFactInBook("Меч призначення");

    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(vi.mocked(toast.success).mock.calls).toEqual([[copy.toast.created]]);
  });
});

describe("CharacterFactsTab search", () => {
  it("requests nothing for a single typed character", async () => {
    renderTab();
    await screen.findByRole("heading", { level: 3, name: "Срібний меч" });

    await userEvent.type(screen.getByRole("textbox", { name: copy.search.label }), "м");
    await pause(500);

    expect(aggregateRequests).toHaveLength(1);
  });

  it("requests the first page with a committed search", async () => {
    renderTab();
    await screen.findByRole("heading", { level: 3, name: "Срібний меч" });

    await userEvent.type(screen.getByRole("textbox", { name: copy.search.label }), "меч");

    await waitFor(() =>
      expect(aggregateRequests.at(-1)).toEqual({ pageNumber: "1", pageSize: "20", q: "меч" }),
    );
  });

  it("restores the full list when the search is cleared", async () => {
    renderTab({ search: "q=меч" });
    await screen.findByRole("heading", { level: 3, name: "Срібний меч" });
    expect(screen.queryByRole("heading", { name: "Плотва" })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: collectionCopy.search.clear }));

    expect(await screen.findByRole("heading", { level: 3, name: "Плотва" })).toBeInTheDocument();
  });

  it("keeps focus in the search after its clear button is pressed", async () => {
    renderTab({ search: "q=меч" });
    await screen.findByRole("heading", { level: 3, name: "Срібний меч" });

    await userEvent.click(screen.getByRole("button", { name: collectionCopy.search.clear }));

    expect(screen.getByRole("textbox", { name: copy.search.label })).toHaveFocus();
  });

  it("ignores a search from the URL that is longer than the limit", async () => {
    renderTab({ search: `q=${"м".repeat(101)}` });

    expect(await screen.findByRole("heading", { level: 3, name: "Плотва" })).toBeInTheDocument();
    expect(aggregateRequests).toEqual([{ pageNumber: "1", pageSize: "20" }]);
  });

  it("keeps the search and the book select usable and the focus in the search while a new search loads", async () => {
    renderTab();
    await screen.findByRole("heading", { level: 3, name: "Срібний меч" });
    respondToAggregate = (query) =>
      query.q === undefined ? respondFromStoredFacts(query) : new Promise<Response>(() => {});
    const search = screen.getByRole("textbox", { name: copy.search.label });

    await userEvent.type(search, "меч");

    expect(await screen.findByText(copy.loading)).toBeInTheDocument();
    expect(search).toBeEnabled();
    expect(search).toHaveFocus();
    expect(search).toHaveValue("меч");
    expect(screen.getByRole("combobox", { name: hubCopy.bookContext.label })).toBeEnabled();
  });

  it("caps the search at one hundred characters", async () => {
    renderTab();
    await screen.findByRole("heading", { level: 3, name: "Срібний меч" });

    expect(screen.getByRole("textbox", { name: copy.search.label })).toHaveAttribute(
      "maxlength",
      "100",
    );
  });

  it("sends a search from the URL that is exactly at the limit", async () => {
    const search = "м".repeat(100);
    renderTab({ search: `q=${search}` });

    await waitFor(() => expect(aggregateRequests).toHaveLength(1));
    expect(aggregateRequests[0]?.q).toBe(search);
  });
});

describe("CharacterFactsTab list states", () => {
  it("shows busy placeholders while the first page loads", async () => {
    respondToAggregate = () => new Promise<Response>(() => {});
    renderTab();

    await screen.findByText(copy.loading);

    expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
    expect(screen.queryAllByRole("article")).toHaveLength(0);
  });

  it("shows placeholders without the search while a book known to have none loads", async () => {
    respondToAggregate = () => new Promise<Response>(() => undefined);
    renderTab({ search: `factBookId=${SECOND_BOOK.id}`, unfilteredTotal: 0 });

    expect(await screen.findByText(copy.loading)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: copy.add })).toHaveLength(1);
    expect(screen.queryByRole("textbox", { name: copy.search.label })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: copy.empty.bookTitle })).not.toBeInTheDocument();
  });

  it("keeps the search while a search in a book known to be empty loads", async () => {
    respondToAggregate = () => new Promise<Response>(() => undefined);
    renderTab({ search: `factBookId=${SECOND_BOOK.id}&q=меч`, unfilteredTotal: 0 });

    await screen.findByText(copy.loading);

    expect(screen.getByRole("textbox", { name: copy.search.label })).toBeInTheDocument();
  });

  it("keeps adding and search while a book known to have facts loads", async () => {
    respondToAggregate = () => new Promise<Response>(() => undefined);
    renderTab({ search: `factBookId=${SECOND_BOOK.id}`, unfilteredTotal: 3 });

    await screen.findByText(copy.loading);

    expect(screen.getAllByRole("button", { name: copy.add })).toHaveLength(1);
    expect(screen.getByRole("textbox", { name: copy.search.label })).toBeInTheDocument();
  });

  it("retries a first page that failed", async () => {
    let failing = true;
    respondToAggregate = (query) =>
      failing
        ? Promise.resolve(jsonResponse({ message: "boom" }, 500))
        : respondFromStoredFacts(query);
    renderTab();

    expect(await screen.findByText(copy.error)).toBeInTheDocument();
    failing = false;
    await userEvent.click(screen.getByRole("button", { name: "Спробувати ще раз" }));

    expect(
      await screen.findByRole("heading", { level: 3, name: "Срібний меч" }),
    ).toBeInTheDocument();
  });

  it("offers only adding the first fact when no fact is recorded yet", async () => {
    storedFacts = [];
    renderTab();

    expect(await screen.findByRole("heading", { name: copy.empty.title })).toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByRole("button", { name: copy.add })).toBeInTheDocument();
  });

  it("announces that the chosen book has no facts", async () => {
    storedFacts = [silverSword];
    renderTab();
    await screen.findByRole("heading", { level: 3, name: "Срібний меч" });

    await pickContextBook(SECOND_BOOK.title);
    await screen.findByRole("heading", { name: copy.empty.bookTitle });

    expect(
      screen.getByText(copy.empty.bookTitle, { selector: "[role='status']" }),
    ).toBeInTheDocument();
  });

  it("hides the search when no fact is recorded yet", async () => {
    storedFacts = [];
    renderTab();

    await screen.findByRole("heading", { name: copy.empty.title });

    expect(screen.queryByRole("textbox", { name: copy.search.label })).not.toBeInTheDocument();
  });

  it("names the empty scope but keeps the applied search when the scope is known to be empty", async () => {
    storedFacts = [];
    renderTab({ search: "q=дракон", unfilteredTotal: 0 });

    await screen.findByRole("heading", { name: copy.empty.title });

    expect(screen.getAllByRole("button", { name: copy.add })).toHaveLength(1);
    expect(screen.getByRole("textbox", { name: copy.search.label })).toHaveValue("дракон");
    expect(
      screen.queryByText(copy.emptySearch.clear, { selector: "button" }),
    ).not.toBeInTheDocument();
  });

  it("blames the search for an empty list while the size of the scope is unknown", async () => {
    storedFacts = [];
    renderTab({ search: "q=дракон", unfilteredTotal: null });

    expect(
      await screen.findByRole("heading", { name: copy.emptySearch.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(copy.emptySearch.clear, { selector: "button" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: copy.empty.title })).not.toBeInTheDocument();
  });

  it("offers a retry instead of the empty scope when the facts fail to load", async () => {
    respondToAggregate = () => Promise.resolve(jsonResponse({ message: "boom" }, 500));
    renderTab({ unfilteredTotal: 0 });

    expect(await screen.findByText(copy.error)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Спробувати ще раз" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: copy.empty.title })).not.toBeInTheDocument();
  });

  it("lists the loaded facts when the known total is a stale zero", async () => {
    renderTab({ unfilteredTotal: 0 });

    expect(
      await screen.findByRole("heading", { level: 3, name: "Срібний меч" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: copy.empty.title })).not.toBeInTheDocument();
  });

  it("offers to clear a search that finds nothing and then shows every fact", async () => {
    renderTab({ search: "q=дракон" });
    await screen.findByRole("heading", { name: copy.emptySearch.title });

    await userEvent.click(screen.getByText(copy.emptySearch.clear, { selector: "button" }));

    expect(await screen.findByRole("heading", { level: 3, name: "Плотва" })).toBeInTheDocument();
  });

  it("moves focus to the search when a search that finds nothing is cleared", async () => {
    renderTab({ search: "q=дракон" });
    await screen.findByRole("heading", { name: copy.emptySearch.title });

    await userEvent.click(screen.getByText(copy.emptySearch.clear, { selector: "button" }));

    expect(screen.getByRole("textbox", { name: copy.search.label })).toHaveFocus();
  });

  it("announces the count and an empty search in one lasting status region", async () => {
    renderTab();
    const status = await screen.findByText("3 факти", { selector: "[role='status']" });

    await userEvent.type(screen.getByRole("textbox", { name: copy.search.label }), "дракон");
    await screen.findByRole("heading", { name: copy.emptySearch.title });

    expect(status).toBeInTheDocument();
    expect(status).toHaveTextContent(copy.emptySearch.title);
  });

  it("focuses the toolbar add button after the first fact is saved from the empty state", async () => {
    storedFacts = [];
    fetchMock.mockImplementation((input, init) => {
      if (init?.method === "POST") storedFacts = [{ ...createdFact, book: FIRST_BOOK }];
      return respondToFetch(input, init);
    });
    renderTab({ appearances: [appearanceIn(FIRST_BOOK)] });
    await screen.findByRole("heading", { name: copy.empty.bookTitle });
    await userEvent.click(screen.getByRole("button", { name: copy.add }));
    const form = await screen.findByRole("dialog", { name: copy.form.createTitle });

    await userEvent.type(within(form).getByRole("textbox", { name: copy.form.title }), "Плотва II");
    await userEvent.type(within(form).getByRole("textbox", { name: copy.form.text }), "Кобила.");
    await userEvent.click(within(form).getByRole("button", { name: copy.form.submitCreate }));

    await waitFor(() => expect(screen.getByRole("button", { name: copy.add })).toHaveFocus());
    expect(screen.getByRole("heading", { level: 3, name: "Плотва II" })).toBeVisible();
  });

  it("keeps the cards when a background refresh fails", async () => {
    const { queryClient } = renderTab();
    await screen.findByRole("heading", { level: 3, name: "Срібний меч" });
    respondToAggregate = () => Promise.resolve(jsonResponse({ message: "boom" }, 500));

    await act(() => queryClient.refetchQueries());

    expect(aggregateRequests).toHaveLength(2);
    expect(await screen.findByText(messages.common.refetchError)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "Срібний меч" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("counts every fact in scope, not only the loaded page", async () => {
    respondWithTwoPages(() => factsPage([roach], { page: 2, pagesCount: 2, totalCount: 3 }));
    renderTab();

    expect(await screen.findByText("3 факти", { selector: "[role='status']" })).toBeInTheDocument();
  });

  it("keeps the loaded facts when the next page fails", async () => {
    respondWithTwoPages(() => jsonResponse({ message: "boom" }, 500));
    renderTab();
    await screen.findByRole("heading", { level: 3, name: "Срібний меч" });

    viewport.enterViewport();

    expect(await screen.findByText(copy.loadMoreError)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "Срібний меч" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 3, name: "Медальйон школи Вовка" }),
    ).toBeInTheDocument();
  });

  it("retries only the page that failed", async () => {
    let nextPageFails = true;
    respondWithTwoPages(() =>
      nextPageFails
        ? jsonResponse({ message: "boom" }, 500)
        : factsPage([roach], { page: 2, pagesCount: 2, totalCount: 3 }),
    );
    renderTab();
    await screen.findByRole("heading", { level: 3, name: "Срібний меч" });
    viewport.enterViewport();
    await screen.findByText(copy.loadMoreError);
    nextPageFails = false;

    await userEvent.click(screen.getByRole("button", { name: "Повторити" }));

    expect(await screen.findByRole("heading", { level: 3, name: "Плотва" })).toBeInTheDocument();
    expect(requestedPages()).toEqual(["1", "2", "2"]);
  });

  it("stops requesting once every page is loaded", async () => {
    respondWithTwoPages(() => factsPage([roach], { page: 2, pagesCount: 2, totalCount: 3 }));
    renderTab();
    await screen.findByRole("heading", { level: 3, name: "Срібний меч" });
    viewport.enterViewport();
    await screen.findByText(copy.allShown);

    viewport.enterViewport();
    await pause(50);

    expect(requestedPages()).toEqual(["1", "2"]);
  });
});
