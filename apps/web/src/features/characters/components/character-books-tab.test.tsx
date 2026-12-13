import "@testing-library/jest-dom/vitest";
import type { BookCharacterView } from "@app/shared";
import type { ReactNode } from "react";

import { NuqsTestingAdapter, type OnUrlUpdateFunction } from "nuqs/adapters/testing";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeBookView } from "@/features/books/components/book-details.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { useCharacterDetails } from "../api/use-character-details";
import { useCharacterExploreSummary } from "../api/use-character-explore-summary";
import {
  makeBookCharacterView,
  makeCharacterAppearanceBook,
  makeCharacterBookExploreSummary,
  makeCharacterDetails,
} from "../model/characters.fixtures";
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

function bookIdOf(index: number): string {
  return `${String(index + 1).padStart(8, "0")}-0000-4000-8000-000000000000`;
}

function BooksTabHarness() {
  const fallbackFocusRef = useRef<HTMLButtonElement>(null);
  const details = useCharacterDetails({ characterId: CHARACTER_ID });
  const exploreSummary = useCharacterExploreSummary({ characterId: CHARACTER_ID });

  return (
    <>
      <button ref={fallbackFocusRef} type="button">
        Вкладки персонажа
      </button>
      {details.data === undefined ? null : (
        <CharacterBooksTab
          appearances={details.data.appearances}
          characterId={CHARACTER_ID}
          exploreSummary={exploreSummary}
          fallbackFocusRef={fallbackFocusRef}
          onOpenBookContent={vi.fn()}
          renderAddMenu={() => null}
        />
      )}
    </>
  );
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function renderTab(search = "", onUrlUpdate?: OnUrlUpdateFunction) {
  renderWithProviders(
    <NuqsTestingAdapter hasMemory onUrlUpdate={onUrlUpdate} searchParams={search}>
      <BooksTabHarness />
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
  await userEvent.click(
    await screen.findByRole("menuitem", { name: messages.characters.card.unlink }),
  );
  await userEvent.click(await screen.findByRole("button", { name: "Прибрати" }));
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

  it("asks for no book context while only the list is shown", async () => {
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });

    expect(contextRequests).toEqual([""]);
  });

  it("offers no title search below six books", async () => {
    servedAppearances = appearancesOf(5);
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });

    expect(screen.queryByRole("textbox", { name: books.filters.search })).not.toBeInTheDocument();
  });

  it("searches the titles once the character is in six books", async () => {
    servedAppearances = appearancesOf(6);
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });

    await userEvent.type(screen.getByRole("textbox", { name: books.filters.search }), "вежа");

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: /Останнє бажання/u })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: /Вежа ластівки/u })).toBeInTheDocument();
  });

  it("offers no impressions filter while no book has an impression", async () => {
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });

    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
  });

  it("narrows the list to the books with an impression", async () => {
    servedAppearances = [appearanceOf(0), appearanceOf(1, { personalImpression: "Сподобався." })];
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });

    await userEvent.click(screen.getByRole("switch", { name: "З враженнями (1)" }));

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: /Останнє бажання/u })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: /Меч призначення/u })).toBeInTheDocument();
  });

  it("counts no hidden impression in the filter", async () => {
    servedAppearances = [
      appearanceOf(0, { hiddenFields: ["personalImpression"], personalImpression: null }),
      appearanceOf(1, { personalImpression: "Сподобався." }),
    ];
    renderTab();
    await screen.findByRole("heading", { name: page.appearancesSection });

    expect(screen.getByRole("switch", { name: "З враженнями (1)" })).toBeInTheDocument();
  });

  it("starts with the impressions filter on from the URL", async () => {
    servedAppearances = [appearanceOf(0), appearanceOf(1, { personalImpression: "Сподобався." })];
    renderTab("impressions=true");

    expect(await screen.findByRole("switch", { name: "З враженнями (1)" })).toBeChecked();
    expect(screen.queryByRole("button", { name: /Останнє бажання/u })).not.toBeInTheDocument();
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

  it("returns to the list once the open book is unlinked", async () => {
    servedAppearances = appearancesOf(3);
    renderTab(`bookId=${bookIdOf(1)}`);
    await screen.findByRole("heading", { level: 2, name: "Меч призначення" });

    await unlinkShownBook();

    expect(
      await screen.findByRole("heading", { name: page.appearancesSection }),
    ).toBeInTheDocument();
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
});
