import "@testing-library/jest-dom/vitest";

import type { BookNotesFacetsView, Nullable } from "@app/shared";
import type { ComponentProps } from "react";

import { parseAsArrayOf, parseAsString, useQueryState } from "nuqs";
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

import type { NoteCharacterContext } from "../model/note-characters";

import { makeBookNote } from "../model/notes.fixtures";
import { CharacterNotesTab } from "./character-notes-tab";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

type TabSetup = {
  context?: Nullable<NoteCharacterContext>;
  onOpenBooks?: () => void;
  onSettled?: () => void;
  requested?: boolean;
  search?: string;
};

const BOOKS = {
  first: { author: null, cover: null, id: "6f1c1d4e-2b1a-4c3d-9e8f-0a1b2c3d4e5f", title: "Дюна" },
  second: {
    author: null,
    cover: null,
    id: "7a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d",
    title: "Месія Дюни",
  },
};

const CHARACTER = { avatarUrl: null, id: "char-1", name: "Пол Атрейдес" };

const CONTEXTS = {
  manyBooks: {
    character: CHARACTER,
    scope: { books: [BOOKS.first, BOOKS.second], kind: "global" },
  },
  oneBook: { character: CHARACTER, scope: { books: [BOOKS.first], kind: "global" } },
} satisfies Record<string, NoteCharacterContext>;

const COPY = {
  ...messages.notes.characterTab,
  safeQuickFilter: new RegExp(`^${messages.notes.archive.quickFilter.no_spoiler}`, "u"),
  spoilerQuickFilter: new RegExp(`^${messages.notes.archive.quickFilter.with_spoiler}`, "u"),
  switchBook: "switch note book",
} as const;

const FACETS: BookNotesFacetsView = {
  authors: [],
  books: [],
  categories: [],
  characters: [],
  customCategories: [],
  quickCounts: { all: 1, favorite: 0, no_spoiler: 1, pinned: 0, with_spoiler: 0 },
};

const NOTE_TEXTS = {
  all: "Нотатка далі за прогрес читання",
  safe: "Безпечна нотатка",
} as const;

const NOTES_PATHS = {
  facets: "/api/notes/books/facets",
  list: "/api/notes/books",
} as const;

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

mockIntersectionObserver();

function json(body: unknown): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    }),
  );
}

function lastListRequest(): URLSearchParams {
  const request = notesRequests(NOTES_PATHS.list).at(-1);
  if (request === undefined) throw new Error("no notes list request");
  return request;
}

function NoteBookSwitch() {
  const [, setNoteBook] = useQueryState("noteBook", parseAsArrayOf(parseAsString));
  return (
    <button onClick={() => void setNoteBook([BOOKS.second.id])} type="button">
      {COPY.switchBook}
    </button>
  );
}

function notesPage(text: string) {
  return {
    items: [makeBookNote({ text })],
    page: 1,
    pagesCount: 1,
    pageSize: 20,
    totalCount: 1,
  };
}

function notesRequests(pathname: string): URLSearchParams[] {
  return fetchMock.mock.calls
    .map(([input]) => new URL(String(input), "http://localhost"))
    .filter((url) => url.pathname === pathname)
    .map((url) => url.searchParams);
}

async function showAllNotes() {
  await userEvent.click(await screen.findByRole("button", { name: COPY.explicit.show }));
  await userEvent.click(
    within(await screen.findByRole("alertdialog")).getByRole("button", {
      name: COPY.explicit.confirm.confirm,
    }),
  );
}

function showTab({
  context = CONTEXTS.oneBook,
  onOpenBooks = vi.fn(),
  onSettled = vi.fn(),
  requested = false,
  search = "",
}: TabSetup = {}) {
  renderWithProviders(
    <NuqsTestingAdapter hasMemory searchParams={search}>
      <CharacterNotesTab
        context={context}
        onOpenBooks={onOpenBooks}
        reveal={{ onSettled, requested }}
      />
      <NoteBookSwitch />
    </NuqsTestingAdapter>,
  );
}

function unsafeRequests(): URLSearchParams[] {
  return [...notesRequests(NOTES_PATHS.list), ...notesRequests(NOTES_PATHS.facets)].filter(
    (query) => query.get("readerSafe") !== "true",
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const method = String(init?.method ?? "GET").toUpperCase();
    if (method === "GET" && url.pathname === NOTES_PATHS.facets) return json(FACETS);
    if (method === "GET" && url.pathname === NOTES_PATHS.list) {
      return json(
        notesPage(url.searchParams.get("readerSafe") === "true" ? NOTE_TEXTS.safe : NOTE_TEXTS.all),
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

describe("CharacterNotesTab scope", () => {
  it("points a character without books to the books tab and asks for no notes", async () => {
    const onOpenBooks = vi.fn();
    showTab({ context: null, onOpenBooks });

    expect(screen.getByRole("heading", { name: COPY.noBooks.title })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: COPY.noBooks.action }));

    expect(onOpenBooks).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("lists the safe notes of the only book in its scope, by page and without a book filter", async () => {
    showTab();

    expect(await screen.findByText(NOTE_TEXTS.safe)).toBeInTheDocument();
    const request = lastListRequest();
    expect(request.get("contextBookId")).toBe(BOOKS.first.id);
    expect(request.get("contextCharacterId")).toBe("char-1");
    expect(request.get("readerSafe")).toBe("true");
    expect(request.get("sort")).toBe("page");
    expect(request.has("book")).toBe(false);
  });

  it("filters the safe notes of a character with many books by noteBook", async () => {
    showTab({ context: CONTEXTS.manyBooks, search: `noteBook=${BOOKS.second.id}` });

    expect(await screen.findByText(NOTE_TEXTS.safe)).toBeInTheDocument();
    const request = lastListRequest();
    expect(request.getAll("book")).toEqual([BOOKS.second.id]);
    expect(request.get("contextCharacterId")).toBe("char-1");
    expect(request.get("readerSafe")).toBe("true");
    expect(request.has("contextBookId")).toBe(false);
  });
});

describe("CharacterNotesTab explicit view", () => {
  it("asks for a confirmation and sends no unsafe request before it or after a cancel", async () => {
    showTab();

    await userEvent.click(await screen.findByRole("button", { name: COPY.explicit.show }));
    const dialog = await screen.findByRole("alertdialog", { name: COPY.explicit.confirm.title });

    expect(unsafeRequests()).toEqual([]);
    await userEvent.click(
      within(dialog).getByRole("button", { name: COPY.explicit.confirm.cancel }),
    );

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(unsafeRequests()).toEqual([]);
    expect(screen.getByRole("button", { name: COPY.explicit.show })).toBeInTheDocument();
  });

  it("lists every note of the character after the confirmation and says so in a banner", async () => {
    showTab();

    await showAllNotes();

    expect(await screen.findByText(NOTE_TEXTS.all)).toBeInTheDocument();
    expect(
      screen.getByText(COPY.explicit.activeBook.replace("{title}", BOOKS.first.title)),
    ).toBeInTheDocument();
    expect(lastListRequest().get("readerSafe")).not.toBe("true");
  });

  it("offers the spoiler quick filter only in the explicit view", async () => {
    showTab();

    await screen.findByRole("radio", { name: COPY.safeQuickFilter });
    expect(screen.queryByRole("radio", { name: COPY.spoilerQuickFilter })).not.toBeInTheDocument();

    await showAllNotes();

    expect(await screen.findByRole("radio", { name: COPY.spoilerQuickFilter })).toBeInTheDocument();
  });

  it("returns to the safe notes from the explicit view", async () => {
    showTab();
    await showAllNotes();
    await screen.findByText(NOTE_TEXTS.all);

    await userEvent.click(screen.getByRole("button", { name: COPY.explicit.hide }));

    expect(await screen.findByText(NOTE_TEXTS.safe)).toBeInTheDocument();
    expect(
      screen.queryByText(COPY.explicit.activeBook.replace("{title}", BOOKS.first.title)),
    ).not.toBeInTheDocument();
    expect(lastListRequest().get("readerSafe")).toBe("true");
  });

  it("returns to the safe notes once noteBook changes", async () => {
    showTab({ context: CONTEXTS.manyBooks, search: `noteBook=${BOOKS.first.id}` });
    await showAllNotes();
    expect(
      await screen.findByText(COPY.explicit.activeBook.replace("{title}", BOOKS.first.title)),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: COPY.switchBook }));

    await waitFor(() => expect(lastListRequest().getAll("book")).toEqual([BOOKS.second.id]));
    expect(lastListRequest().get("readerSafe")).toBe("true");
    expect(screen.queryByText(/зокрема спойлери/u)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: COPY.explicit.show })).toBeInTheDocument();
  });

  it("opens the confirmation at once when a hidden note asks for it and settles the request", async () => {
    const onSettled = vi.fn();
    showTab({ onSettled, requested: true });

    const dialog = await screen.findByRole("alertdialog", { name: COPY.explicit.confirm.title });
    await userEvent.click(
      within(dialog).getByRole("button", { name: COPY.explicit.confirm.confirm }),
    );

    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(NOTE_TEXTS.all)).toBeInTheDocument();
  });
});
