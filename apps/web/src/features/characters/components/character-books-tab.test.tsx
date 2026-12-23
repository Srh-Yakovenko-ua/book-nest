import "@testing-library/jest-dom/vitest";
import type { BookCharacterView } from "@app/shared";
import type { ReactNode } from "react";

import { createTranslator } from "next-intl";
import { NuqsTestingAdapter, type OnUrlUpdateFunction } from "nuqs/adapters/testing";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeBookView } from "@/features/books/components/book-details.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { CharacterBooksImpressionFilter } from "../model/character-books-tab";
import type { CharacterHubLayout } from "../model/use-character-hub-layout";

import { useCharacterDetails } from "../api/use-character-details";
import { useCharacterExploreSummary } from "../api/use-character-explore-summary";
import {
  makeBookCharacterView,
  makeCharacterAppearanceBook,
  makeCharacterBookExploreSummary,
  makeCharacterDetails,
  makeUnlinkPreview,
} from "../model/characters.fixtures";
import { useCharacterHubNavigation } from "../model/use-character-hub-navigation";
import { CharacterBooksTab } from "./character-books-tab";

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

const CHARACTER_ID = "0f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f";

const TITLES = [
  "Останнє бажання",
  "Меч призначення",
  "Кров ельфів",
  "Час презирства",
  "Хрещення вогнем",
  "Вежа ластівки",
] as const;

const NEW_BOOK = { id: "3d4e5f60-7182-4c9d-8e1f-2a3b4c5d6e7f", title: "Володарка озера" };

const books = messages.characters.page.hub.books;
const page = messages.characters.page;
const collectionCopy = messages.common.collection;
const filtersCopy = messages.common.filters;
const translateBooksResults = createTranslator({
  locale: "uk",
  messages,
  namespace: "characters.page.hub.books.results",
});

const CHARACTER_PATH = `/api/characters/${CHARACTER_ID}`;
const APPEARANCE_PATH = new RegExp(`^/api/books/(?<bookId>[^/]+)/characters/${CHARACTER_ID}$`);
const LINK_PATH = /^\/api\/books\/(?<bookId>[^/]+)\/characters$/;

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let contextRequests: string[];
let servedAppearances: BookCharacterView[];

function appearanceOf(index: number, overrides: Partial<BookCharacterView> = {}) {
  const id = bookIdOf(index);
  return makeBookCharacterView({
    book: makeCharacterAppearanceBook({ id, title: TITLES[index] ?? `Книга ${index}` }),
    bookId: id,
    characterId: CHARACTER_ID,
    id: `appearance-${id}`,
    ...overrides,
  });
}

function appearancesOf(count: number): BookCharacterView[] {
  return Array.from({ length: count }, (_, index) => appearanceOf(index));
}

function appearancesWithImpressions(
  count: number,
  impressionIndexes: readonly number[],
): BookCharacterView[] {
  return Array.from({ length: count }, (_, index) =>
    appearanceOf(
      index,
      impressionIndexes.includes(index) ? { personalImpression: "Сподобався." } : {},
    ),
  );
}

function bookIdOf(index: number): string {
  return `${String(index + 1).padStart(8, "0")}-0000-4000-8000-000000000000`;
}

function BooksTabHarness({ layout }: { layout: CharacterHubLayout }) {
  const fallbackFocusRef = useRef<HTMLButtonElement>(null);
  const details = useCharacterDetails({ characterId: CHARACTER_ID });
  const exploreSummary = useCharacterExploreSummary({ characterId: CHARACTER_ID });
  const navigation = useCharacterHubNavigation(details.data?.appearances ?? []);

  return (
    <>
      <button ref={fallbackFocusRef} type="button">
        Вкладки персонажа
      </button>
      {details.data === undefined ? null : (
        <CharacterBooksTab
          appearances={details.data.appearances}
          characterId={CHARACTER_ID}
          characterName="Цирі"
          exploreSummary={exploreSummary}
          fallbackFocusRef={fallbackFocusRef}
          layout={layout}
          list={navigation.booksList}
          onOpenBookContent={vi.fn()}
          onReturnToList={navigation.returnToBooksList}
          onSelectBook={navigation.openBook}
        />
      )}
    </>
  );
}

function emptyResultClearAll(): HTMLElement {
  const [, emptyResultButton] = screen.getAllByRole("button", { name: filtersCopy.clearAll });
  if (emptyResultButton === undefined) throw new Error("the empty result offers no clear all");
  return emptyResultButton;
}

function foundLine(count: number): string {
  return translateBooksResults("found", { count });
}

function impressionChipName(filter: CharacterBooksImpressionFilter, count: number): string {
  return `${books.filters.impressions[filter]} ${count}`;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function listStatus(): HTMLElement {
  return within(screen.getByRole("region", { name: page.appearancesSection })).getByRole("status");
}

async function openTitleSearch(): Promise<HTMLElement> {
  await userEvent.click(await screen.findByRole("button", { name: books.filters.openSearch }));
  return screen.findByRole("textbox", { name: books.filters.search });
}

function renderTab(
  search = "",
  onUrlUpdate?: OnUrlUpdateFunction,
  layout: CharacterHubLayout = "wide",
) {
  renderWithProviders(
    <NuqsTestingAdapter hasMemory onUrlUpdate={onUrlUpdate} searchParams={`tab=books&${search}`}>
      <BooksTabHarness layout={layout} />
    </NuqsTestingAdapter>,
  );
}

function respondToFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(String(input), "http://localhost");
  const method = init?.method ?? "GET";
  if (method === "GET" && url.pathname === CHARACTER_PATH) {
    contextRequests.push(url.searchParams.get("contextBookId") ?? "");
    return Promise.resolve(jsonResponse(makeCharacterDetails({ appearances: servedAppearances })));
  }
  if (method === "GET" && url.pathname === `${CHARACTER_PATH}/explore-summary`) {
    return Promise.resolve(
      jsonResponse({
        books: servedAppearances.map(({ bookId }, index) =>
          makeCharacterBookExploreSummary({ bookId, factsCount: index + 4 }),
        ),
        characterId: CHARACTER_ID,
      }),
    );
  }
  if (method === "GET" && url.pathname === "/api/books") {
    return Promise.resolve(
      jsonResponse({
        items: [
          makeBookView({ id: bookIdOf(0), title: TITLES[0] }),
          makeBookView({ id: NEW_BOOK.id, title: NEW_BOOK.title }),
        ],
        page: 1,
        pagesCount: 1,
        pageSize: 20,
        totalCount: 2,
      }),
    );
  }
  if (method === "GET" && url.pathname.endsWith(`/characters/${CHARACTER_ID}/unlink-preview`)) {
    return Promise.resolve(jsonResponse(makeUnlinkPreview()));
  }
  const unlinkedBookId = APPEARANCE_PATH.exec(url.pathname)?.groups?.bookId;
  if (method === "DELETE" && unlinkedBookId !== undefined) {
    servedAppearances = servedAppearances.filter((entry) => entry.bookId !== unlinkedBookId);
    return Promise.resolve(new Response(null, { status: 204 }));
  }
  const linkedBookId = LINK_PATH.exec(url.pathname)?.groups?.bookId;
  if (method === "POST" && linkedBookId !== undefined) {
    servedAppearances = [
      ...servedAppearances,
      makeBookCharacterView({
        book: makeCharacterAppearanceBook(NEW_BOOK),
        bookId: linkedBookId,
        characterId: CHARACTER_ID,
        id: `appearance-${linkedBookId}`,
      }),
    ];
    return Promise.resolve(
      jsonResponse(makeCharacterDetails({ appearances: servedAppearances }), 201),
    );
  }
  return Promise.reject(new Error(`unexpected ${method} ${url.pathname}`));
}

async function unlinkShownBook() {
  await userEvent.click(await screen.findByRole("button", { name: books.actions.menu }));
  await userEvent.click(await screen.findByRole("menuitem", { name: books.actions.unlink }));
  const confirm = await screen.findByRole("button", {
    name: messages.characters.unlink.confirmAction,
  });
  await waitFor(() => expect(confirm).toBeEnabled());
  await userEvent.click(confirm);
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  contextRequests = [];
  servedAppearances = appearancesOf(2);

  fetchMock.mockReset();
  fetchMock.mockImplementation(respondToFetch);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("CharacterBooksTab without books", () => {
  it("explains that the character is in no book yet under the books heading", async () => {
    servedAppearances = [];
    renderTab();

    expect(
      await screen.findByRole("heading", { level: 3, name: books.empty.title }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: page.appearancesSection }),
    ).toBeInTheDocument();
  });

  it("opens the add to book dialog from the empty state", async () => {
    servedAppearances = [];
    renderTab();

    await userEvent.click(await screen.findByRole("button", { name: books.addAppearance.action }));

    expect(
      await screen.findByRole("dialog", { name: books.addAppearance.title }),
    ).toBeInTheDocument();
  });
});

describe("CharacterBooksTab with one book", () => {
  it("opens the only book directly without a way back", async () => {
    servedAppearances = appearancesOf(1);
    renderTab();

    expect(
      await screen.findByRole("heading", { level: 2, name: "Останнє бажання" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: books.back })).not.toBeInTheDocument();
  });

  it("keeps the books header with the count and the add action over the only book", async () => {
    servedAppearances = appearancesOf(1);
    renderTab();

    expect(
      await screen.findByRole("heading", { level: 2, name: page.appearancesSection }),
    ).toBeInTheDocument();
    expect(screen.getByText("1 книга")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: books.addAppearance.action })).toBeInTheDocument();
  });

  it("asks for the details of the character in the context of that book only", async () => {
    servedAppearances = appearancesOf(1);
    renderTab();
    await screen.findByRole("heading", { level: 2, name: "Останнє бажання" });

    await waitFor(() => expect(contextRequests).toContain(bookIdOf(0)));
    expect(contextRequests.filter((bookId) => bookId !== "")).toEqual([bookIdOf(0)]);
  });

  it("returns to the empty state once the only book is unlinked", async () => {
    servedAppearances = appearancesOf(1);
    renderTab();
    await screen.findByRole("heading", { level: 2, name: "Останнє бажання" });

    await unlinkShownBook();

    expect(await screen.findByRole("heading", { name: books.empty.title })).toBeInTheDocument();
  });
});

describe("CharacterBooksTab list", () => {
  it("lists every book of the character", async () => {
    renderTab();

    expect(
      await screen.findByRole("heading", { name: page.appearancesSection }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Останнє бажання/u })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Меч призначення/u })).toBeInTheDocument();
  });

  it("makes each row one button with no link or second control in it", async () => {
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });
    const list = screen.getByRole("list");

    expect(within(list).getAllByRole("button")).toHaveLength(2);
    expect(within(list).queryAllByRole("link")).toEqual([]);
  });

  it("asks for no book context while only the list is shown", async () => {
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });

    expect(contextRequests).toEqual([""]);
  });

  it.each([7, 14])("offers no title search below fifteen books, for %i", async (count) => {
    servedAppearances = appearancesOf(count);
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });

    expect(
      screen.queryByRole("button", { name: books.filters.openSearch }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: books.filters.search })).not.toBeInTheDocument();
  });

  it("keeps the title search of fifteen books collapsed behind its toggle", async () => {
    servedAppearances = appearancesOf(15);
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });

    expect(screen.getByRole("button", { name: books.filters.openSearch })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.queryByRole("textbox", { name: books.filters.search })).not.toBeInTheDocument();
  });

  it("focuses the title search it opens and offers to collapse it", async () => {
    servedAppearances = appearancesOf(15);
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });

    const search = await openTitleSearch();

    await waitFor(() => expect(search).toHaveFocus());
    expect(screen.getByRole("button", { name: books.filters.closeSearch })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("drops the title query but keeps the impressions chip when the search collapses", async () => {
    servedAppearances = appearancesWithImpressions(15, [1, 5]);
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });
    await userEvent.click(screen.getByRole("radio", { name: impressionChipName("with", 2) }));
    await userEvent.type(await openTitleSearch(), "вежа");
    await screen.findByText(foundLine(1));

    await userEvent.click(screen.getByRole("button", { name: books.filters.closeSearch }));

    expect(await screen.findByText(foundLine(2))).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: books.filters.search })).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: impressionChipName("with", 2) })).toBeChecked();
    expect(await openTitleSearch()).toHaveValue("");
  });

  it("clears the title query from inside the field and keeps the search open", async () => {
    servedAppearances = appearancesOf(15);
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });
    await userEvent.type(await openTitleSearch(), "вежа");
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: /Останнє бажання/u })).not.toBeInTheDocument(),
    );

    await userEvent.click(screen.getByRole("button", { name: collectionCopy.search.clear }));

    expect(await screen.findByRole("button", { name: /Останнє бажання/u })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: books.filters.search })).toHaveValue("");
    expect(within(screen.getByRole("list")).getAllByRole("button")).toHaveLength(15);
  });

  it("searches the titles once the character is in fifteen books", async () => {
    servedAppearances = appearancesOf(15);
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });

    await userEvent.type(await openTitleSearch(), "вежа");

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: /Останнє бажання/u })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: /Вежа ластівки/u })).toBeInTheDocument();
  });

  it("matches the titles regardless of case and surrounding spaces", async () => {
    servedAppearances = appearancesOf(15);
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });

    await userEvent.type(await openTitleSearch(), "  ВЕЖА  ");

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: /Останнє бажання/u })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: /Вежа ластівки/u })).toBeInTheDocument();
  });

  it("offers no impressions filter while no book has a visible impression", async () => {
    servedAppearances = [
      appearanceOf(0),
      appearanceOf(1, { hiddenFields: ["personalImpression"], personalImpression: null }),
    ];
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });

    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
  });

  it("keeps the impressions filter while it is narrowed with no impression left", async () => {
    renderTab("impressions=with");

    expect(await screen.findByRole("radio", { name: impressionChipName("with", 0) })).toBeChecked();
    expect(listStatus()).toHaveTextContent(collectionCopy.results.empty);
  });

  it("narrows the list to the books with an impression", async () => {
    servedAppearances = [appearanceOf(0), appearanceOf(1, { personalImpression: "Сподобався." })];
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });

    await userEvent.click(screen.getByRole("radio", { name: impressionChipName("with", 1) }));

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: /Останнє бажання/u })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: /Меч призначення/u })).toBeInTheDocument();
  });

  it("lists the books without a visible impression, a spoiler-hidden one included", async () => {
    servedAppearances = [
      appearanceOf(0),
      appearanceOf(1, { hiddenFields: ["personalImpression"], personalImpression: null }),
      appearanceOf(2, { personalImpression: "Сподобався." }),
    ];
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });

    await userEvent.click(screen.getByRole("radio", { name: impressionChipName("without", 2) }));

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: /Кров ельфів/u })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: /Останнє бажання/u })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Меч призначення/u })).toBeInTheDocument();
  });

  it("counts a spoiler-hidden impression under the books without one", async () => {
    servedAppearances = [
      appearanceOf(0, { hiddenFields: ["personalImpression"], personalImpression: null }),
      appearanceOf(1, { personalImpression: "Сподобався." }),
    ];
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });

    expect(screen.getByRole("radio", { name: impressionChipName("all", 2) })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: impressionChipName("with", 1) })).toBeInTheDocument();
    expect(
      screen.getByRole("radio", { name: impressionChipName("without", 1) }),
    ).toBeInTheDocument();
  });

  it("keeps the impressions counts of every book while a title is searched", async () => {
    servedAppearances = appearancesWithImpressions(15, [1, 5]);
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });

    await userEvent.type(await openTitleSearch(), "вежа");
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: /Останнє бажання/u })).not.toBeInTheDocument(),
    );

    expect(screen.getByRole("radio", { name: impressionChipName("all", 15) })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: impressionChipName("with", 2) })).toBeInTheDocument();
    expect(
      screen.getByRole("radio", { name: impressionChipName("without", 13) }),
    ).toBeInTheDocument();
  });

  it("reports the books found under an active filter and keeps the header total", async () => {
    servedAppearances = appearancesWithImpressions(6, [1, 5]);
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });

    await userEvent.click(screen.getByRole("radio", { name: impressionChipName("with", 2) }));

    expect(await screen.findByText(foundLine(2))).toBeInTheDocument();
    expect(screen.getByText("6 книг")).toBeInTheDocument();
  });

  it("clears both the title query and the filter with the reset", async () => {
    servedAppearances = appearancesWithImpressions(15, [1, 5]);
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });
    await userEvent.click(screen.getByRole("radio", { name: impressionChipName("with", 2) }));
    await userEvent.type(await openTitleSearch(), "вежа");
    await screen.findByText(foundLine(1));

    await userEvent.click(screen.getByRole("button", { name: filtersCopy.clearAll }));

    expect(await screen.findByRole("button", { name: /Останнє бажання/u })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: books.filters.search })).toHaveValue("");
    expect(screen.getByRole("radio", { name: impressionChipName("all", 15) })).toBeChecked();
    expect(screen.queryByText(foundLine(1))).not.toBeInTheDocument();
  });

  it("clears both criteria from the empty result", async () => {
    servedAppearances = appearancesWithImpressions(15, [1, 5]);
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });
    await userEvent.click(screen.getByRole("radio", { name: impressionChipName("without", 13) }));
    await userEvent.type(await openTitleSearch(), "вежа");
    await waitFor(() => expect(listStatus()).toHaveTextContent(collectionCopy.results.empty));

    await userEvent.click(emptyResultClearAll());

    expect(await screen.findByRole("button", { name: /Вежа ластівки/u })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: books.filters.search })).toHaveValue("");
    expect(screen.getByRole("radio", { name: impressionChipName("all", 15) })).toBeChecked();
  });

  it("moves the focus to the open title search after clearing all of fifteen books", async () => {
    servedAppearances = appearancesWithImpressions(15, [1, 5]);
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });
    await userEvent.click(screen.getByRole("radio", { name: impressionChipName("with", 2) }));
    await userEvent.type(await openTitleSearch(), "вежа");
    await screen.findByText(foundLine(1));

    await userEvent.click(screen.getByRole("button", { name: filtersCopy.clearAll }));

    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: books.filters.search })).toHaveFocus(),
    );
  });

  it("offers no clear all next to the results while only the impressions filter narrows the list", async () => {
    servedAppearances = appearancesWithImpressions(15, [1, 5]);
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });
    await userEvent.click(screen.getByRole("radio", { name: impressionChipName("with", 2) }));

    expect(await screen.findByText(foundLine(2))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: filtersCopy.clearAll })).not.toBeInTheDocument();
  });

  it("offers no clear all next to the results while only the title query narrows the list", async () => {
    servedAppearances = appearancesWithImpressions(15, [1, 5]);
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });
    await userEvent.type(await openTitleSearch(), "вежа");

    expect(await screen.findByText(foundLine(1))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: filtersCopy.clearAll })).not.toBeInTheDocument();
  });

  it("offers to clear only the title query when it alone finds nothing", async () => {
    servedAppearances = appearancesOf(15);
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });

    await userEvent.type(await openTitleSearch(), "дракон");

    await waitFor(() => expect(listStatus()).toHaveTextContent(collectionCopy.results.empty));
    expect(screen.getAllByRole("button", { name: collectionCopy.search.clear })).toHaveLength(2);
    expect(screen.queryByRole("button", { name: filtersCopy.clearAll })).not.toBeInTheDocument();
  });

  it("moves the focus to the open title search after clearing the empty result of fifteen books", async () => {
    servedAppearances = appearancesWithImpressions(15, [1, 5]);
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });
    await userEvent.click(screen.getByRole("radio", { name: impressionChipName("without", 13) }));
    await userEvent.type(await openTitleSearch(), "вежа");
    await waitFor(() => expect(listStatus()).toHaveTextContent(collectionCopy.results.empty));

    await userEvent.click(emptyResultClearAll());

    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: books.filters.search })).toHaveFocus(),
    );
  });

  it("moves the focus to the books heading after clearing the empty result of fewer than fifteen books", async () => {
    renderTab("impressions=with");

    await userEvent.click(await screen.findByRole("button", { name: filtersCopy.clearAll }));

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: page.appearancesSection })).toHaveFocus(),
    );
  });

  it("keeps the status of the list empty while no criterion is active", async () => {
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });

    expect(listStatus()).toHaveTextContent(/^$/u);
  });

  it("reports the books found in the status of the list under an active criterion", async () => {
    servedAppearances = appearancesWithImpressions(6, [1, 5]);
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });

    await userEvent.click(screen.getByRole("radio", { name: impressionChipName("with", 2) }));

    await waitFor(() => expect(listStatus()).toHaveTextContent(foundLine(2)));
  });

  it("reports nothing found in the status of the list when no book matches", async () => {
    renderTab("impressions=with");

    await waitFor(() => expect(listStatus()).toHaveTextContent(collectionCopy.results.empty));
  });

  it("starts on the books with an impression from a legacy URL", async () => {
    servedAppearances = [appearanceOf(0), appearanceOf(1, { personalImpression: "Сподобався." })];
    renderTab("impressions=true");

    expect(await screen.findByRole("radio", { name: impressionChipName("with", 1) })).toBeChecked();
    expect(screen.queryByRole("button", { name: /Останнє бажання/u })).not.toBeInTheDocument();
  });

  it("starts on the books without an impression from the URL", async () => {
    servedAppearances = [appearanceOf(0), appearanceOf(1, { personalImpression: "Сподобався." })];
    renderTab("impressions=without");

    expect(
      await screen.findByRole("radio", { name: impressionChipName("without", 1) }),
    ).toBeChecked();
    expect(screen.queryByRole("button", { name: /Меч призначення/u })).not.toBeInTheDocument();
  });

  it("writes the chosen impressions chip to the URL and drops it for every book", async () => {
    servedAppearances = [appearanceOf(0), appearanceOf(1, { personalImpression: "Сподобався." })];
    const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
    renderTab("", onUrlUpdate);
    await screen.findByRole("heading", { name: page.appearancesSection });
    const lastUrl = () => onUrlUpdate.mock.lastCall?.[0].searchParams;

    await userEvent.click(screen.getByRole("radio", { name: impressionChipName("with", 1) }));
    await waitFor(() => expect(lastUrl()?.get("impressions")).toBe("with"));

    await userEvent.click(screen.getByRole("radio", { name: impressionChipName("without", 1) }));
    await waitFor(() => expect(lastUrl()?.get("impressions")).toBe("without"));

    await userEvent.click(screen.getByRole("radio", { name: impressionChipName("all", 2) }));
    await waitFor(() => expect(lastUrl()?.has("impressions")).toBe(false));
  });

  it("opens the book picked in the list with a way back and focuses its title", async () => {
    const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
    renderTab("", onUrlUpdate);

    await userEvent.click(await screen.findByRole("button", { name: /Меч призначення/u }));

    const heading = await screen.findByRole("heading", { level: 2, name: "Меч призначення" });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.getByRole("button", { name: books.back })).toBeInTheDocument();
    expect(onUrlUpdate.mock.lastCall?.[0].searchParams.get("bookId")).toBe(bookIdOf(1));
  });

  it("counts the content of the opened book only", async () => {
    renderTab(`bookId=${bookIdOf(1)}`);

    expect(await screen.findByRole("button", { name: "Факти в цій книзі: 5" })).toBeInTheDocument();
  });

  it("returns to the list and focuses the row of the book it came from", async () => {
    renderTab();
    await userEvent.click(await screen.findByRole("button", { name: /Меч призначення/u }));
    await screen.findByRole("heading", { level: 2, name: "Меч призначення" });

    await userEvent.click(screen.getByRole("button", { name: books.back }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Меч призначення/u })).toHaveFocus(),
    );
  });

  it("returns to the list with its title query and filter kept", async () => {
    servedAppearances = appearancesWithImpressions(15, [1, 5]);
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });
    await userEvent.click(screen.getByRole("radio", { name: impressionChipName("with", 2) }));
    await userEvent.type(await openTitleSearch(), "меч");
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: /Вежа ластівки/u })).not.toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole("button", { name: /Меч призначення/u }));
    await screen.findByRole("heading", { level: 2, name: "Меч призначення" });

    await userEvent.click(screen.getByRole("button", { name: books.back }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Меч призначення/u })).toHaveFocus(),
    );
    const search = screen.getByRole("textbox", { name: books.filters.search });
    expect(search).toBeVisible();
    expect(search).toHaveValue("меч");
    expect(screen.getByRole("radio", { name: impressionChipName("with", 2) })).toBeChecked();
    expect(screen.getByText(foundLine(1))).toBeInTheDocument();
  });

  it("hands the focus to the fallback when the row of the book it left is filtered out", async () => {
    servedAppearances = appearancesWithImpressions(2, [1]);
    renderTab(`bookId=${bookIdOf(0)}&impressions=with`);
    await screen.findByRole("heading", { level: 2, name: "Останнє бажання" });

    await userEvent.click(screen.getByRole("button", { name: books.back }));

    expect(await screen.findByRole("button", { name: /Меч призначення/u })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Останнє бажання/u })).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Вкладки персонажа" })).toHaveFocus(),
    );
  });

  it("returns to the list once the open book is unlinked", async () => {
    servedAppearances = appearancesOf(3);
    renderTab(`bookId=${bookIdOf(1)}`);
    await screen.findByRole("heading", { level: 2, name: "Меч призначення" });

    await unlinkShownBook();

    expect(
      await screen.findByRole("heading", { name: page.appearancesSection }),
    ).toBeInTheDocument();
  });

  it("drops the title search and its query once fewer than fifteen books are left", async () => {
    servedAppearances = appearancesOf(15);
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });
    await userEvent.type(await openTitleSearch(), "вежа");
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: /Останнє бажання/u })).not.toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole("button", { name: /Вежа ластівки/u }));
    await screen.findByRole("heading", { level: 2, name: "Вежа ластівки" });

    await unlinkShownBook();

    await waitFor(() => {
      const section = screen.getByRole("region", { name: page.appearancesSection });
      expect(within(within(section).getByRole("list")).getAllByRole("button")).toHaveLength(14);
    });
    expect(
      screen.queryByRole("button", { name: books.filters.openSearch }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: books.filters.closeSearch }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: books.filters.search })).not.toBeInTheDocument();
    expect(listStatus()).toHaveTextContent(/^$/u);
  });

  it("recovers from a book the character is not in with a way back", async () => {
    renderTab("bookId=7a7a7a7a-0000-4000-8000-000000000000");

    expect(await screen.findByRole("heading", { name: page.unavailableTitle })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: books.back }));

    expect(
      await screen.findByRole("heading", { name: page.appearancesSection }),
    ).toBeInTheDocument();
  });
});

describe("CharacterBooksTab book switcher", () => {
  const anyBookSwitcher = { name: new RegExp(books.switcher.change, "u") };
  const switcherName = [
    books.switcher.position.replace("{position}", "2").replace("{total}", "3"),
    books.switcher.change,
  ].join(" ");

  it("tells the position of the open book in the narrow layout", async () => {
    servedAppearances = appearancesOf(3);
    renderTab(`bookId=${bookIdOf(1)}`, undefined, "narrow");

    expect(await screen.findByRole("combobox", { name: switcherName })).toBeInTheDocument();
  });

  it("offers every book of the character and no way to all books", async () => {
    servedAppearances = appearancesOf(3);
    renderTab(`bookId=${bookIdOf(1)}`, undefined, "narrow");

    await userEvent.click(await screen.findByRole("combobox", { name: switcherName }));

    expect(await screen.findByRole("option", { name: "Останнє бажання" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Меч призначення" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Кров ельфів" })).toBeInTheDocument();
    expect(screen.getAllByRole("option")).toHaveLength(3);
  });

  it("opens the book chosen in the switcher and focuses its title", async () => {
    servedAppearances = appearancesOf(3);
    const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
    renderTab(`bookId=${bookIdOf(1)}`, onUrlUpdate, "narrow");

    await userEvent.click(await screen.findByRole("combobox", { name: switcherName }));
    await userEvent.click(await screen.findByRole("option", { name: "Кров ельфів" }));

    const heading = await screen.findByRole("heading", { level: 2, name: "Кров ельфів" });
    await waitFor(() => expect(heading).toHaveFocus());
    await waitFor(() =>
      expect(onUrlUpdate.mock.lastCall?.[0].searchParams.get("bookId")).toBe(bookIdOf(2)),
    );
  });

  it("shows no switcher in the wide layout", async () => {
    servedAppearances = appearancesOf(3);
    renderTab(`bookId=${bookIdOf(1)}`);

    await screen.findByRole("heading", { level: 2, name: "Меч призначення" });

    expect(screen.queryByRole("combobox", anyBookSwitcher)).not.toBeInTheDocument();
  });

  it("shows no switcher for the only book", async () => {
    servedAppearances = appearancesOf(1);
    renderTab("", undefined, "narrow");

    await screen.findByRole("heading", { level: 2, name: "Останнє бажання" });

    expect(screen.queryByRole("combobox", anyBookSwitcher)).not.toBeInTheDocument();
  });

  it("shows no switcher over the list", async () => {
    servedAppearances = appearancesOf(3);
    renderTab("", undefined, "narrow");

    await screen.findByRole("heading", { name: page.appearancesSection });

    expect(screen.queryByRole("combobox", anyBookSwitcher)).not.toBeInTheDocument();
  });
});

describe("CharacterBooksTab adding a book", () => {
  it("offers only the books the character is not in yet", async () => {
    servedAppearances = appearancesOf(1);
    renderTab();
    await userEvent.click(await screen.findByRole("button", { name: books.addAppearance.action }));
    const dialog = await screen.findByRole("dialog", { name: books.addAppearance.title });

    expect(await within(dialog).findByRole("radio", { name: /Володарка озера/u })).toBeVisible();
    expect(
      within(dialog).queryByRole("radio", { name: /Останнє бажання/u }),
    ).not.toBeInTheDocument();
  });

  it("opens the newly linked book after adding the character to it", async () => {
    servedAppearances = appearancesOf(1);
    renderTab();
    await userEvent.click(await screen.findByRole("button", { name: books.addAppearance.action }));
    const dialog = await screen.findByRole("dialog", { name: books.addAppearance.title });
    await userEvent.click(await within(dialog).findByRole("radio", { name: /Володарка озера/u }));

    await userEvent.click(within(dialog).getByRole("button", { name: books.addAppearance.submit }));

    expect(
      await screen.findByRole("heading", { level: 2, name: "Володарка озера" }),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: books.back })).toBeInTheDocument();
  });

  it("asks for a book at the field when nothing is chosen and keeps the dialog", async () => {
    servedAppearances = appearancesOf(1);
    renderTab();
    await userEvent.click(await screen.findByRole("button", { name: books.addAppearance.action }));
    const dialog = await screen.findByRole("dialog", { name: books.addAppearance.title });
    await within(dialog).findByRole("radio", { name: /Володарка озера/u });

    await userEvent.click(within(dialog).getByRole("button", { name: books.addAppearance.submit }));

    expect(await within(dialog).findByText(messages.common.form.required.book)).toBeInTheDocument();
  });
});
