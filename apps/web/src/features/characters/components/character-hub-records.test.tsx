import "@testing-library/jest-dom/vitest";
import type { BookCharacterView, CharacterAggregateFactView } from "@app/shared";
import type { ReactNode } from "react";

import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeBookDetailsView } from "@/features/books/components/book-details.fixtures";
import {
  makeRelationshipGroupsPage,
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

import {
  makeBookCharacterSummary,
  makeBookCharacterView,
  makeCharacterAppearanceBook,
  makeCharacterBookExploreSummary,
  makeCharacterDetails,
  makeCharacterFact,
} from "../model/characters.fixtures";
import { CharacterDetailsPage } from "./character-details-page";

const router = { push: vi.fn(), replace: vi.fn() };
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
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), warning: vi.fn() }),
}));

type LinkedBook = { id: string; title: string };

const { book: OTHER_BOOK, geralt: GERALT, secondBook: BOOK } = RELATIONSHIP_FIXTURE;

const facts = messages.characters.facts;
const hub = messages.characters.page.hub;

const CONTENT_ROWS = {
  anyFacts: /^Факти в цій книзі/u,
  oneFact: "Факти в цій книзі: 1",
  twoNotes: "Нотатки в цій книзі: 2",
} as const;

const TABS = {
  books: new RegExp(`^${facts.tabs.books}`, "u"),
  facts: new RegExp(`^${facts.tabs.facts}`, "u"),
} as const;

const bookFact = factIn(BOOK, {
  id: "a1a1a1a1-0000-4000-8000-000000000011",
  text: "Приходить до Брокілону сам.",
  title: "Гість дріад",
});
const otherBookFact = factIn(OTHER_BOOK, {
  id: "a1a1a1a1-0000-4000-8000-000000000012",
  text: "Бореться зі стригою до світанку.",
  title: "Ніч у Визімі",
});

const PATHS = {
  bookFacts: `/api/books/${BOOK.id}/characters/${GERALT.id}/facts`,
  bookPage: `/api/books/${BOOK.id}`,
  chapters: `/api/books/${BOOK.id}/chapters`,
  characterCount: `/api/books/${BOOK.id}/character-summary`,
  details: `/api/characters/${GERALT.id}`,
  exploreSummary: `/api/characters/${GERALT.id}/explore-summary`,
  facts: `/api/characters/${GERALT.id}/facts`,
  groups: "/api/character-relationships/groups",
  notes: "/api/notes/books",
} as const;

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let respondToExploreSummary: () => Promise<Response>;
let storedFacts: CharacterAggregateFactView[];

function appearanceIn(book: LinkedBook): BookCharacterView {
  return makeBookCharacterView({
    book: makeCharacterAppearanceBook(book),
    bookId: book.id,
    characterId: GERALT.id,
    id: `appearance-${book.id}`,
  });
}

function factIn(
  { id, title }: LinkedBook,
  content: Pick<CharacterAggregateFactView, "id" | "text" | "title">,
): CharacterAggregateFactView {
  return {
    ...makeCharacterFact({ chapter: null, page: null, ...content }),
    book: { id, title },
  };
}

function findBookProfile(): Promise<HTMLElement> {
  return screen.findByRole("tabpanel", { name: TABS.books });
}

function jsonResponse(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json" },
      status,
    }),
  );
}

async function openFactForm(): Promise<HTMLElement> {
  const profile = within(await findBookProfile());
  await userEvent.click(await profile.findByRole("button", { name: hub.books.add.action }));
  await userEvent.click(await screen.findByRole("menuitem", { name: hub.books.add.fact }));
  return screen.findByRole("dialog", { name: facts.form.createTitle });
}

function pageOf<T>(items: T[]) {
  return {
    items,
    page: 1,
    pagesCount: items.length === 0 ? 0 : 1,
    pageSize: 20,
    totalCount: items.length,
  };
}

function respondFromStoredFacts(): Promise<Response> {
  return jsonResponse({
    books: [
      makeCharacterBookExploreSummary({
        bookId: BOOK.id,
        factsCount: storedFactsIn(BOOK.id).length,
        notesCount: 2,
      }),
      makeCharacterBookExploreSummary({
        bookId: OTHER_BOOK.id,
        factsCount: storedFactsIn(OTHER_BOOK.id).length,
      }),
    ],
    characterId: GERALT.id,
  });
}

function respondToFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const { pathname, searchParams } = new URL(String(input), "http://localhost");
  const route = `${(init?.method ?? "GET").toUpperCase()} ${pathname}`;
  switch (route) {
    case `DELETE ${PATHS.bookFacts}/${bookFact.id}`:
      storedFacts = storedFacts.filter((fact) => fact.id !== bookFact.id);
      return Promise.resolve(new Response(null, { status: 204 }));
    case `GET ${PATHS.bookPage}`:
      return jsonResponse(makeBookDetailsView(BOOK));
    case `GET ${PATHS.chapters}`:
      return jsonResponse({ chapters: [] });
    case `GET ${PATHS.characterCount}`:
      return jsonResponse(makeBookCharacterSummary({ bookId: BOOK.id, totalVisibleCharacters: 2 }));
    case `GET ${PATHS.details}`:
      return jsonResponse(
        makeCharacterDetails({
          appearances: [appearanceIn(OTHER_BOOK), appearanceIn(BOOK)],
          ...GERALT,
        }),
      );
    case `GET ${PATHS.exploreSummary}`:
      return respondToExploreSummary();
    case `GET ${PATHS.facts}`:
      return jsonResponse(pageOf(storedFactsIn(searchParams.get("bookId") ?? undefined)));
    case `GET ${PATHS.groups}`:
      return jsonResponse(makeRelationshipGroupsPage([]));
    case `GET ${PATHS.notes}`:
      return jsonResponse(
        pageOf(
          ["note-1", "note-2"].map((id) =>
            makeBookNote({ book: { author: "Анджей Сапковський", cover: null, ...BOOK }, id }),
          ),
        ),
      );
    case `POST ${PATHS.bookFacts}`:
      storedFacts = [...storedFacts, bookFact];
      return jsonResponse(makeCharacterFact(bookFact), 201);
    default:
      return Promise.reject(new Error(`unexpected fetch: ${route}`));
  }
}

async function saveFact(form: HTMLElement) {
  const fields = within(form);
  await userEvent.type(fields.getByRole("textbox", { name: facts.form.title }), bookFact.title);
  await userEvent.type(fields.getByRole("textbox", { name: facts.form.text }), bookFact.text);
  await userEvent.click(fields.getByRole("button", { name: facts.form.submitCreate }));
}

function showBookProfile() {
  const search = `tab=books&bookId=${BOOK.id}`;
  pageSearch = new URLSearchParams(search);
  renderWithProviders(
    <NuqsTestingAdapter hasMemory searchParams={search}>
      <CharacterDetailsPage characterId={GERALT.id} />
    </NuqsTestingAdapter>,
    { queryClient: createTestQueryClient({ staleTime: Infinity }) },
  );
}

function storedFactsIn(bookId?: string): CharacterAggregateFactView[] {
  return storedFacts.filter((fact) => bookId === undefined || fact.book.id === bookId);
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  respondToExploreSummary = respondFromStoredFacts;
  storedFacts = [otherBookFact];

  fetchMock.mockReset();
  fetchMock.mockImplementation(respondToFetch);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("CharacterHub book profile after a change of its facts", () => {
  it("lists no facts for a book without them", async () => {
    showBookProfile();

    const profile = within(await findBookProfile());

    expect(
      await profile.findByRole("heading", { name: hub.books.explore.title }),
    ).toBeInTheDocument();
    expect(await profile.findByRole("button", { name: CONTENT_ROWS.twoNotes })).toBeInTheDocument();
    expect(profile.queryByRole("button", { name: CONTENT_ROWS.anyFacts })).not.toBeInTheDocument();
  });

  it("lists the first fact of the book as soon as it is added from the profile", async () => {
    showBookProfile();

    await saveFact(await openFactForm());

    const profile = within(await findBookProfile());
    expect(await profile.findByRole("button", { name: CONTENT_ROWS.oneFact })).toBeInTheDocument();
  });

  it("stops listing the facts once the last one is deleted from the facts tab", async () => {
    storedFacts = [otherBookFact, bookFact];
    showBookProfile();
    await userEvent.click(
      await within(await findBookProfile()).findByRole("button", { name: CONTENT_ROWS.oneFact }),
    );

    const factsPanel = within(await screen.findByRole("tabpanel", { name: TABS.facts }));
    await userEvent.click(
      await factsPanel.findByRole("button", {
        name: facts.card.menu.replace("{title}", bookFact.title),
      }),
    );
    await userEvent.click(await screen.findByRole("menuitem", { name: facts.card.delete }));
    const confirmation = within(await screen.findByRole("alertdialog"));
    await userEvent.click(confirmation.getByRole("button", { name: facts.deleteDialog.confirm }));
    await factsPanel.findByRole("heading", { name: facts.empty.bookTitle });
    await userEvent.click(screen.getByRole("tab", { name: TABS.books }));

    const profile = within(await findBookProfile());
    expect(await profile.findByRole("button", { name: CONTENT_ROWS.twoNotes })).toBeInTheDocument();
    await waitFor(() =>
      expect(
        profile.queryByRole("button", { name: CONTENT_ROWS.anyFacts }),
      ).not.toBeInTheDocument(),
    );
  });
});

describe("CharacterHub book profile without its explore summary", () => {
  beforeEach(() => {
    respondToExploreSummary = () => jsonResponse({ message: "boom" }, 500);
  });

  it("still starts a fact in this book", async () => {
    showBookProfile();
    await within(await findBookProfile()).findByText(hub.explore.error);

    const form = within(await openFactForm());

    expect(
      form.getByText(facts.form.bookCaption.replace("{title}", BOOK.title)),
    ).toBeInTheDocument();
    expect(form.queryByRole("combobox", { name: facts.form.book })).not.toBeInTheDocument();
  });

  it("closes the form once the fact is saved", async () => {
    showBookProfile();
    await within(await findBookProfile()).findByText(hub.explore.error);

    await saveFact(await openFactForm());

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalledWith(facts.toast.created);
  });
});
