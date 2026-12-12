import "@testing-library/jest-dom/vitest";
import type { BookCharacterView, CharacterAggregateFactView, CharacterFactView } from "@app/shared";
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

import {
  makeBookCharacterView,
  makeCharacterAppearanceBook,
  makeCharacterFact,
} from "../model/characters.fixtures";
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

type SaveRequest = { body: unknown; method: string; path: string };

const viewport = mockIntersectionObserver();

const copy = messages.characters.facts;

const PATHS = {
  aggregate: "/api/characters/char-1/facts",
  book: /^\/api\/books\/[^/]+$/,
  bookFacts: /^\/api\/books\/(?<bookId>[^/]+)\/characters\/char-1\/facts$/,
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

const silverSword = factIn(FIRST_BOOK, "fact-1", "Срібний меч");
const wolfMedallion = factIn(FIRST_BOOK, "fact-2", "Медальйон школи Вовка");
const roach = factIn(SECOND_BOOK, "fact-3", "Плотва");
const soddenProphecy = makeCharacterFact({ id: "fact-4", title: "Пророцтво про Содден" });
const createdFact = makeCharacterFact({ id: "fact-5", text: "Нова кобила.", title: "Плотва II" });

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let aggregateRequests: Record<string, string>[];
let bookFactsRequests: string[];
let respondToAggregate: (query: Record<string, string>) => Promise<Response>;
let saveRequests: SaveRequest[];
let safeFacts: CharacterAggregateFactView[];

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

async function confirmExplicitView() {
  await userEvent.click(await screen.findByRole("button", { name: copy.explicit.show }));
  const confirmation = await screen.findByRole("alertdialog", {
    name: copy.explicit.confirm.title,
  });
  await userEvent.click(
    within(confirmation).getByRole("button", { name: copy.explicit.confirm.confirm }),
  );
}

function factIn(book: FactBook, id: string, title: string): CharacterAggregateFactView {
  return {
    ...makeCharacterFact({ chapter: null, id, page: null, text: `Опис: ${title}.`, title }),
    book,
  };
}

function factsPage(
  items: (CharacterAggregateFactView | CharacterFactView)[],
  { page = 1, pagesCount = 1, totalCount = items.length } = {},
): Response {
  return jsonResponse({ items, page, pagesCount, pageSize: 20, totalCount });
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

async function pickFilterBook(title: string) {
  await userEvent.click(await screen.findByRole("combobox", { name: copy.filter.label }));
  await userEvent.click(await screen.findByRole("option", { name: title }));
}

function renderTab({
  appearances = [appearanceIn(FIRST_BOOK), appearanceIn(SECOND_BOOK)],
  onUrlUpdate,
  search = "",
}: {
  appearances?: BookCharacterView[];
  onUrlUpdate?: OnUrlUpdateFunction;
  search?: string;
} = {}) {
  const onOpenBooks = vi.fn();
  const view = renderWithProviders(
    <NuqsTestingAdapter hasMemory onUrlUpdate={onUrlUpdate} searchParams={search}>
      <CharacterFactsTab appearances={appearances} characterId="char-1" onOpenBooks={onOpenBooks} />
    </NuqsTestingAdapter>,
    { queryClient: createTestQueryClient({ staleTime: Infinity }) },
  );
  return { onOpenBooks, queryClient: view.queryClient };
}

function requestedPages(): string[] {
  return aggregateRequests.map((query) => query.pageNumber ?? "");
}

function respondFromSafeFacts(query: Record<string, string>): Promise<Response> {
  const search = (query.q ?? "").toLowerCase();
  const items = safeFacts.filter(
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
  const bookFactsId = PATHS.bookFacts.exec(url.pathname)?.groups?.bookId;
  if (method === "GET" && bookFactsId !== undefined) {
    bookFactsRequests.push(bookFactsId);
    return Promise.resolve(factsPage([silverSword, wolfMedallion, soddenProphecy]));
  }
  if (method === "GET" && PATHS.book.test(url.pathname)) {
    return Promise.resolve(jsonResponse(makeBookDetailsView({ pagesCount: 336 })));
  }
  if (method === "GET" && PATHS.chapters.test(url.pathname)) {
    return Promise.resolve(jsonResponse({ chapters: [] }));
  }
  const isSave =
    (method === "POST" && bookFactsId !== undefined) ||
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

function showBookRecordsAction() {
  const options = vi.mocked(toast.success).mock.lastCall?.[1];
  if (options === undefined || typeof options.action !== "object" || options.action === null) {
    return undefined;
  }
  return options.action as unknown as { label: string; onClick: () => void };
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  aggregateRequests = [];
  bookFactsRequests = [];
  saveRequests = [];
  safeFacts = [silverSword, wolfMedallion, roach];
  respondToAggregate = respondFromSafeFacts;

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
  it("names the only book as the source and offers no book select", async () => {
    renderTab({ appearances: [appearanceIn(FIRST_BOOK)] });

    expect(await screen.findByText("Джерело: Останнє бажання")).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: copy.filter.label })).not.toBeInTheDocument();
  });

  it("asks for the safe facts of the character without a book filter", async () => {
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

  it("offers all available books and each book of the character in the select", async () => {
    renderTab();

    await userEvent.click(await screen.findByRole("combobox", { name: copy.filter.label }));

    expect((await screen.findAllByRole("option")).map((option) => option.textContent)).toEqual([
      copy.filter.all,
      "Останнє бажання",
      "Меч призначення",
    ]);
  });

  it("narrows the list to the picked book and writes it into the URL", async () => {
    const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
    renderTab({ onUrlUpdate });
    await screen.findByRole("heading", { level: 3, name: "Срібний меч" });

    await pickFilterBook("Меч призначення");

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

  it("opens filtered to the book named in the URL", async () => {
    renderTab({ search: `factBookId=${SECOND_BOOK.id}` });

    expect(await screen.findByRole("heading", { level: 3, name: "Плотва" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: copy.filter.label })).toHaveTextContent(
      "Меч призначення",
    );
    expect(aggregateRequests).toEqual([
      { bookId: SECOND_BOOK.id, pageNumber: "1", pageSize: "20" },
    ]);
  });

  it("offers the full records of a book only once a single book is in scope", async () => {
    renderTab();
    await screen.findByRole("heading", { level: 3, name: "Срібний меч" });

    expect(screen.queryByRole("button", { name: copy.explicit.show })).not.toBeInTheDocument();
  });
});

describe("CharacterFactsTab explicit book records", () => {
  it("asks for confirmation before loading every record of the only book", async () => {
    renderTab({ appearances: [appearanceIn(FIRST_BOOK)] });

    await userEvent.click(await screen.findByRole("button", { name: copy.explicit.show }));

    const confirmation = await screen.findByRole("alertdialog", {
      name: copy.explicit.confirm.title,
    });
    expect(confirmation).toHaveTextContent("«Останнє бажання»");
    expect(bookFactsRequests).toEqual([]);
  });

  it("stays on the safe list when the confirmation is cancelled", async () => {
    renderTab({ appearances: [appearanceIn(FIRST_BOOK)] });
    await userEvent.click(await screen.findByRole("button", { name: copy.explicit.show }));
    const confirmation = await screen.findByRole("alertdialog", {
      name: copy.explicit.confirm.title,
    });

    await userEvent.click(
      within(confirmation).getByRole("button", { name: copy.explicit.confirm.cancel }),
    );

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(bookFactsRequests).toEqual([]);
    expect(screen.getByRole("button", { name: copy.explicit.show })).toBeInTheDocument();
  });

  it("lists every record of the book with a banner after confirmation", async () => {
    renderTab({ appearances: [appearanceIn(FIRST_BOOK)] });

    await confirmExplicitView();

    expect(
      await screen.findByRole("heading", { level: 3, name: "Пророцтво про Содден" }),
    ).toBeInTheDocument();
    expect(bookFactsRequests).toEqual([FIRST_BOOK.id]);
    expect(
      screen.getByText(
        "Показано всі записи книги «Останнє бажання», зокрема ті, що далі за ваш прогрес читання.",
      ),
    ).toBeInTheDocument();
  });

  it("returns to the safe list from the explicit view", async () => {
    renderTab({ appearances: [appearanceIn(FIRST_BOOK)] });
    await confirmExplicitView();
    await screen.findByRole("heading", { level: 3, name: "Пророцтво про Содден" });

    await userEvent.click(screen.getByRole("button", { name: copy.explicit.hide }));

    await waitFor(() =>
      expect(
        screen.queryByRole("heading", { level: 3, name: "Пророцтво про Содден" }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.queryByText(/^Показано всі записи книги/u)).not.toBeInTheDocument();
  });

  it("leaves the explicit view when the book filter changes", async () => {
    renderTab({ search: `factBookId=${FIRST_BOOK.id}` });
    await confirmExplicitView();
    await screen.findByRole("heading", { level: 3, name: "Пророцтво про Содден" });

    await pickFilterBook("Меч призначення");

    expect(await screen.findByRole("heading", { level: 3, name: "Плотва" })).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 3, name: "Пророцтво про Содден" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/^Показано всі записи книги/u)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.explicit.show })).toBeInTheDocument();
  });
});

describe("CharacterFactsTab editing and creating", () => {
  it("saves an edit through the book the fact belongs to", async () => {
    renderTab();
    await userEvent.click(await screen.findByRole("button", { name: "Дії з фактом «Плотва»" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: copy.card.edit }));
    const form = await screen.findByRole("dialog", { name: copy.form.editTitle });

    await userEvent.type(within(form).getByRole("textbox", { name: copy.form.title }), " II");
    await userEvent.click(within(form).getByRole("button", { name: copy.form.submitEdit }));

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

  it("prefills the filtered book for a new fact", async () => {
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

  it("confirms a created fact that the refreshed safe list shows", async () => {
    renderTab();
    await screen.findByRole("heading", { level: 3, name: "Срібний меч" });
    safeFacts = [...safeFacts, { ...createdFact, book: SECOND_BOOK }];

    await addFactInBook("Меч призначення");

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(copy.toast.created));
    expect(showBookRecordsAction()).toBeUndefined();
  });

  it("offers the book records when the refreshed safe list hides the created fact", async () => {
    renderTab();
    await screen.findByRole("heading", { level: 3, name: "Срібний меч" });

    await addFactInBook("Меч призначення");

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        copy.toast.createdHidden,
        expect.objectContaining({
          action: expect.objectContaining({ label: copy.toast.showBookRecords }),
        }),
      ),
    );
  });

  it("asks to show the records of the book the hidden fact was created in", async () => {
    const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
    renderTab({ onUrlUpdate });
    await screen.findByRole("heading", { level: 3, name: "Срібний меч" });
    await addFactInBook("Меч призначення");
    await waitFor(() => expect(showBookRecordsAction()).toBeDefined());

    act(() => showBookRecordsAction()?.onClick());

    const confirmation = await screen.findByRole("alertdialog", {
      name: copy.explicit.confirm.title,
    });
    expect(confirmation).toHaveTextContent("«Меч призначення»");
    expect(onUrlUpdate.mock.lastCall?.[0].searchParams.get("factBookId")).toBe(SECOND_BOOK.id);
    expect(bookFactsRequests).toEqual([]);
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

    await userEvent.click(screen.getByRole("button", { name: copy.search.clear }));

    expect(await screen.findByRole("heading", { level: 3, name: "Плотва" })).toBeInTheDocument();
  });

  it("keeps focus in the search after its clear button is pressed", async () => {
    renderTab({ search: "q=меч" });
    await screen.findByRole("heading", { level: 3, name: "Срібний меч" });

    await userEvent.click(screen.getByRole("button", { name: copy.search.clear }));

    expect(screen.getByRole("textbox", { name: copy.search.label })).toHaveFocus();
  });

  it("ignores a search from the URL that is longer than the limit", async () => {
    renderTab({ search: `q=${"м".repeat(101)}` });

    expect(await screen.findByRole("heading", { level: 3, name: "Плотва" })).toBeInTheDocument();
    expect(aggregateRequests).toEqual([{ pageNumber: "1", pageSize: "20" }]);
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

  it("retries a first page that failed", async () => {
    let failing = true;
    respondToAggregate = (query) =>
      failing
        ? Promise.resolve(jsonResponse({ message: "boom" }, 500))
        : respondFromSafeFacts(query);
    renderTab();

    expect(await screen.findByText(copy.error)).toBeInTheDocument();
    failing = false;
    await userEvent.click(screen.getByRole("button", { name: "Спробувати ще раз" }));

    expect(
      await screen.findByRole("heading", { level: 3, name: "Срібний меч" }),
    ).toBeInTheDocument();
  });

  it("offers only adding the first fact when no fact is recorded yet", async () => {
    safeFacts = [];
    renderTab();

    expect(await screen.findByRole("heading", { name: copy.empty.title })).toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByRole("button", { name: copy.add })).toBeInTheDocument();
  });

  it("hides the search when no fact is recorded yet", async () => {
    safeFacts = [];
    renderTab();

    await screen.findByRole("heading", { name: copy.empty.title });

    expect(screen.queryByRole("textbox", { name: copy.search.label })).not.toBeInTheDocument();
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
    safeFacts = [];
    fetchMock.mockImplementation((input, init) => {
      if (init?.method === "POST") safeFacts = [{ ...createdFact, book: FIRST_BOOK }];
      return respondToFetch(input, init);
    });
    renderTab({ appearances: [appearanceIn(FIRST_BOOK)] });
    await screen.findByRole("heading", { name: copy.empty.title });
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
