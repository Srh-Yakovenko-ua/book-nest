import "@testing-library/jest-dom/vitest";

import type {
  BookNotesFacetsView,
  BookNotesOverviewView,
  BookNotesSummaryView,
  NoteMemoryView,
  NoteView,
  Nullable,
  PostFinishNotesView,
  SeriesBeforeNextBookView,
  SeriesNotesFacetsView,
  SeriesNotesOverviewView,
  SeriesNotesSummaryView,
} from "@app/shared";
import type { OnUrlUpdateFunction, UrlUpdateEvent } from "nuqs/adapters/testing";
import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeSeriesOverview } from "@/features/series/model/series.fixtures";
import messages from "@/messages/uk.json";
import { fireEvent, renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { NotesArchiveScope } from "../model/notes-archive-config";

import { notesKeys } from "../api/notes-keys";
import { makeBookNote, makeSeriesNote } from "../model/notes.fixtures";
import { NotesArchiveView } from "./notes-archive-view";

const { routerPush } = vi.hoisted(() => ({ routerPush: vi.fn() }));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
  usePathname: () => "/",
  useRouter: () => ({ push: routerPush, replace: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

type ArchiveReplies = {
  facets?: Reply;
  impression?: Reply;
  list?: (url: string) => Promise<Response>;
  overview?: Reply;
  presence?: Reply;
  review?: Reply;
  summary?: Reply;
};

type RecordedRequest = { body: unknown; method: string; url: string };

type Reply = () => Promise<Response>;

type VisibilityRecord = {
  active: boolean;
  callback: IntersectionObserverCallback;
  elements: Element[];
  options: IntersectionObserverInit | undefined;
};

const IDS = {
  finishedBook: "3f2a9c4e-8b1d-4e7a-9c3b-2d5e6f7a8b9c",
  otherAuthor: "5b6c7d8e-9f0a-4b1c-8d2e-3f4a5b6c7d8e",
  readingCycle: "8f1c2b3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
  seriesA: "1a1a1a1a-1a1a-4a1a-8a1a-1a1a1a1a1a1a",
  seriesB: "9b9b9b9b-9b9b-4b9b-8b9b-9b9b9b9b9b9b",
} as const;

const ARCHIVE_NOTE_TEXT = {
  books: "Нотатка з архіву книг.",
  series: "Нотатка з архіву серій.",
} as const;

const CONTENT_STATE = messages.common.contentState;

const FILTERS = messages.common.filters;

const RESULTS = messages.common.collection.results;

const translateFilters = createTranslator({ locale: "uk", messages, namespace: "common.filters" });

const OTHER_AUTHOR_NAME = "Урсула Ле Ґуїн";

const PATHS = {
  impression: "/api/notes/rediscovery/impression",
  presence: { books: "/api/books/overview", series: "/api/series/overview" },
  review: "/api/notes/books/post-finish/review",
} as const;

const BOOK_SUMMARY: BookNotesSummaryView = {
  bookNotesCount: 12,
  booksWithFiveOrMoreNotesCount: 1,
  booksWithNotesCount: 4,
  createdLast30DaysCount: 3,
  topAuthor: { leadersCount: 1, name: "Френк Герберт", notesCount: 8 },
  topBook: { leadersCount: 1, notesCount: 6, title: "Дюна" },
};

const SERIES_SUMMARY: SeriesNotesSummaryView = {
  createdLast30DaysCount: 0,
  seriesNotesCount: 5,
  seriesWithNotesCount: 2,
  seriesWithThreeOrMoreNotesCount: 1,
  topAuthor: { leadersCount: 1, name: "Френк Герберт", notesCount: 3 },
  topSeries: { leadersCount: 1, name: "Хроніки Дюни", notesCount: 3 },
};

const EMPTY_SUMMARY = {
  books: {
    bookNotesCount: 0,
    booksWithFiveOrMoreNotesCount: 0,
    booksWithNotesCount: 0,
    createdLast30DaysCount: 0,
    topAuthor: null,
    topBook: null,
  } satisfies BookNotesSummaryView,
  series: {
    createdLast30DaysCount: 0,
    seriesNotesCount: 0,
    seriesWithNotesCount: 0,
    seriesWithThreeOrMoreNotesCount: 0,
    topAuthor: null,
    topSeries: null,
  } satisfies SeriesNotesSummaryView,
};

const QUICK_COUNTS = { all: 1, favorite: 0, no_spoiler: 1, pinned: 0, with_spoiler: 0 };

const BOOK_FACETS: BookNotesFacetsView = {
  authors: [],
  books: [],
  categories: [],
  characters: [],
  customCategories: [],
  quickCounts: QUICK_COUNTS,
};

const SERIES_FACETS: SeriesNotesFacetsView = {
  authors: [],
  categories: [],
  customCategories: [],
  genres: [],
  quickCounts: QUICK_COUNTS,
  series: [],
};

const BOOK_MEMORY: NoteMemoryView = {
  impressionKey: "memory:note-7:2026-09-18",
  note: makeBookNote({ id: "note-7", text: "Спогад про Арракіс." }),
  source: {
    authors: [{ id: "author-1", name: "Френк Герберт" }],
    cover: null,
    id: "book-1",
    seriesPosition: null,
    title: "Дюна",
    type: "book",
  },
};

const POST_FINISH: PostFinishNotesView = {
  book: { author: "Лорен Робертс", cover: null, id: IDS.finishedBook, title: "Безрозсудна" },
  favoritesCount: 2,
  finishedAt: "2026-09-10",
  notesCount: 5,
  pinnedCount: 1,
  readingCycleId: IDS.readingCycle,
};

const BEFORE_NEXT_BOOK: SeriesBeforeNextBookView = {
  continuation: {
    authors: [{ id: "author-1", name: "Френк Герберт" }],
    cover: null,
    id: "book-3",
    ownershipStatus: "none",
    progress: null,
    readingStatus: "reading",
    reason: "reading",
    seriesPosition: 3,
    title: "Діти Дюни",
  },
  notes: [
    {
      ...makeBookNote({ id: "note-recap", text: "Що сталося на Арракісі." }),
      sourceBook: { id: "book-1", seriesPosition: 1, title: "Дюна" },
    },
  ],
  previewLimit: 5,
  series: { id: IDS.seriesA, knownBooksCount: 6, title: "Хроніки Дюни", totalBooks: 6 },
  totalCount: 1,
};

const SERIES_MEMORY: NoteMemoryView = {
  impressionKey: "memory:note-8:2026-09-18",
  note: makeSeriesNote({ id: "note-8", text: "Спогад про Хроніки." }),
  source: { id: IDS.seriesA, title: "Хроніки Дюни", type: "series" },
};

const EMPTY_BOOK_OVERVIEW: BookNotesOverviewView = { memoryNote: null, postFinish: null };

const requests: RecordedRequest[] = [];
const visibilityObservers: VisibilityRecord[] = [];

class VisibilityObserverStub {
  private readonly record: VisibilityRecord;

  constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    this.record = { active: true, callback, elements: [], options };
    visibilityObservers.push(this.record);
  }

  disconnect() {
    this.record.active = false;
  }

  observe(element: Element) {
    this.record.elements.push(element);
  }

  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }

  unobserve() {}
}

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", VisibilityObserverStub);
  stubViewport("wide");
});

afterEach(() => {
  vi.unstubAllGlobals();
  requests.length = 0;
  visibilityObservers.length = 0;
  routerPush.mockClear();
});

describe("NotesArchiveView books overview", () => {
  it("shows the rediscovered note above the post-finish recap", async () => {
    mockArchive("books", { overview: json({ memoryNote: BOOK_MEMORY, postFinish: POST_FINISH }) });

    renderArchive("books");

    expect(
      await (await findSidebar()).findByRole("region", { name: "Після завершення" }),
    ).toBeVisible();
    expect(sidebarRegionNames()).toEqual(["Згадати нотатку", "Після завершення"]);
  });

  it("shows the post-finish recap alone when no note is due for rediscovery", async () => {
    mockArchive("books", { overview: json({ memoryNote: null, postFinish: POST_FINISH }) });

    renderArchive("books");

    expect(
      await (await findSidebar()).findByRole("region", { name: "Після завершення" }),
    ).toBeVisible();
    expect(sidebarRegionNames()).toEqual(["Після завершення"]);
  });

  it("leaves no overview sidebar behind when both blocks are empty", async () => {
    mockArchive("books", { overview: json(EMPTY_BOOK_OVERVIEW) });

    renderArchive("books");

    expect(await screen.findByText(ARCHIVE_NOTE_TEXT.books)).toBeInTheDocument();
    await waitFor(() => expect(overviewRequests("books")).toHaveLength(1));
    expect(screen.queryByRole("complementary", { name: "Огляд нотаток" })).not.toBeInTheDocument();
  });

  it("asks for the overview once while the sidebar and the mobile trigger both read it", async () => {
    mockArchive("books", { overview: json({ memoryNote: BOOK_MEMORY, postFinish: POST_FINISH }) });

    renderArchive("books");

    expect(
      await (await findSidebar()).findByRole("region", { name: "Згадати нотатку" }),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Огляд нотаток" })).toBeInTheDocument();
    expect(overviewRequests("books")).toHaveLength(1);
  });

  it("asks for the overview once when the phone drawer shows the same blocks", async () => {
    stubViewport("narrow");
    mockArchive("books", { overview: json({ memoryNote: BOOK_MEMORY, postFinish: POST_FINISH }) });

    renderArchive("books");

    await userEvent.click(await screen.findByRole("button", { name: "Огляд нотаток" }));
    const drawer = await screen.findByRole("dialog", { name: "Огляд нотаток" });

    expect(await within(drawer).findByRole("region", { name: "Згадати нотатку" })).toBeVisible();
    expect(screen.queryByRole("complementary", { name: "Огляд нотаток" })).not.toBeInTheDocument();
    expect(overviewRequests("books")).toHaveLength(1);
  });

  it("shows the title of a rediscovered note as a heading above its text", async () => {
    mockArchive("books", {
      overview: json({
        memoryNote: { ...BOOK_MEMORY, note: { ...BOOK_MEMORY.note, title: "Пустеля памʼятає" } },
        postFinish: null,
      }),
    });

    renderArchive("books");

    const memory = await (await findSidebar()).findByRole("region", { name: "Згадати нотатку" });
    const title = within(memory).getByRole("heading", { level: 4, name: "Пустеля памʼятає" });
    expect(
      title.compareDocumentPosition(within(memory).getByText("Спогад про Арракіс.")) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0);
  });

  it("adds no title heading to an untitled rediscovered note", async () => {
    mockArchive("books", { overview: json({ memoryNote: BOOK_MEMORY, postFinish: null }) });

    renderArchive("books");

    const memory = await (await findSidebar()).findByRole("region", { name: "Згадати нотатку" });
    expect(
      within(memory)
        .getAllByRole("heading")
        .map((heading) => heading.textContent),
    ).toEqual(["Згадати нотатку", "Дюна"]);
  });
});

describe("NotesArchiveView layout", () => {
  it("reads the search, then the notes, then the contextual column", async () => {
    mockArchive("books", { overview: json({ memoryNote: BOOK_MEMORY, postFinish: POST_FINISH }) });

    renderArchive("books");

    const aside = await screen.findByRole("complementary", { name: "Огляд нотаток" });
    const search = await screen.findByLabelText("Пошук у нотатках книг");
    const results = screen.getByRole("heading", { level: 2, name: "Список нотаток" });
    expect(search.compareDocumentPosition(results) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(results.compareDocumentPosition(aside) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("gives the phone overview trigger its dialog state and returns focus to it on close", async () => {
    stubViewport("narrow");
    mockArchive("books", { overview: json({ memoryNote: BOOK_MEMORY, postFinish: POST_FINISH }) });

    renderArchive("books");

    const trigger = await screen.findByRole("button", { name: "Огляд нотаток" });
    expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    await userEvent.click(trigger);
    await screen.findByRole("dialog", { name: "Огляд нотаток" });
    expect(trigger).toHaveAttribute("aria-expanded", "true");

    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(trigger).toHaveFocus());
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });
});

describe("NotesArchiveView filters", () => {
  it("explains that the character filter of the books archive skips spoiler notes", async () => {
    mockArchive("books");

    renderArchive("books");
    await userEvent.click(await screen.findByRole("button", { name: FILTERS.trigger }));

    expect(
      within(await screen.findByRole("dialog")).getByText(
        "Фільтр за персонажами показує лише нотатки без спойлерів.",
      ),
    ).toBeInTheDocument();
  });
});

describe("NotesArchiveView author chip", () => {
  const authorChip = (name: string) =>
    messages.notes.archive.activeFilters.author.replace("{name}", name);

  it("names the author from the facets once they load", async () => {
    mockArchive("books", {
      facets: json({
        ...BOOK_FACETS,
        authors: [{ count: 1, id: IDS.otherAuthor, name: OTHER_AUTHOR_NAME }],
      }),
    });

    renderArchive("books", `?author=${IDS.otherAuthor}`);

    const active = within(await screen.findByRole("group", { name: FILTERS.activeLabel }));
    expect(await active.findByText(authorChip(OTHER_AUTHOR_NAME))).toBeInTheDocument();
  });

  it("shows the author chip as loading while the facets are on the way", async () => {
    mockArchive("books", { facets: () => new Promise<Response>(() => undefined) });

    renderArchive("books", `?author=${IDS.otherAuthor}`);

    const active = within(await screen.findByRole("group", { name: FILTERS.activeLabel }));
    expect(active.getByText(authorChip(messages.common.loading))).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(IDS.otherAuthor))).not.toBeInTheDocument();
  });

  it("calls the author unavailable, never by its id, when the facets fail", async () => {
    mockArchive("books", { facets: failure(500) });

    renderArchive("books", `?author=${IDS.otherAuthor}`);

    const active = within(await screen.findByRole("group", { name: FILTERS.activeLabel }));
    expect(await active.findByText(authorChip(FILTERS.unavailable.author))).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(IDS.otherAuthor))).not.toBeInTheDocument();
  });
});

describe("NotesArchiveView filter drawer", () => {
  async function openDrawer(activeCount: number) {
    await userEvent.click(
      await screen.findByRole("button", {
        name: translateFilters("triggerCount", { count: activeCount }),
      }),
    );
    return screen.findByRole("dialog", { name: FILTERS.title });
  }

  it("commits a reset drawer as one URL update that clears every group", async () => {
    mockArchive("books");
    const { events, onUrlUpdate } = trackUrl();
    renderArchive("books", `?category=plot&author=${IDS.otherAuthor}&sort=oldest`, onUrlUpdate);
    const drawer = within(await openDrawer(2));

    await userEvent.click(drawer.getByRole("button", { name: FILTERS.reset }));
    expect(events).toEqual([]);
    await userEvent.click(drawer.getByRole("button", { name: FILTERS.apply }));

    await waitFor(() => expect(events).toHaveLength(1));
    const url = events[0]?.searchParams;
    expect(url?.get("category")).toBeNull();
    expect(url?.get("author")).toBeNull();
    expect(url?.get("sort")).toBe("oldest");
  });

  it("writes nothing when an unchanged drawer is applied", async () => {
    mockArchive("books");
    const { events, onUrlUpdate } = trackUrl();
    renderArchive("books", "?category=plot", onUrlUpdate);
    const drawer = within(await openDrawer(1));

    await userEvent.click(drawer.getByRole("button", { name: FILTERS.apply }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: FILTERS.title })).not.toBeInTheDocument(),
    );
    expect(events).toEqual([]);
  });
});

describe("NotesArchiveView series overview", () => {
  it("shows the before-continuation recap above the rediscovered note", async () => {
    mockArchive("series", {
      overview: json({ beforeNextBook: BEFORE_NEXT_BOOK, memoryNote: SERIES_MEMORY }),
    });

    renderArchive("series");

    expect(
      await (await findSidebar()).findByRole("region", { name: "Згадати нотатку" }),
    ).toBeVisible();
    expect(sidebarRegionNames()).toEqual(["Перед продовженням серії", "Згадати нотатку"]);
  });

  it("hands the series of the link to the overview in the order the link lists them", async () => {
    mockArchive("series", { overview: json(seriesOverview()) });

    renderArchive("series", `?series=${IDS.seriesB},${IDS.seriesA}`);

    await waitFor(() => expect(overviewRequests("series")).toHaveLength(1));
    expect(searchParamsOf(overviewRequests("series")[0]).getAll("series")).toEqual([
      IDS.seriesB,
      IDS.seriesA,
    ]);
  });

  it("names a rediscovered series note as a note about the series", async () => {
    mockArchive("series", { overview: json(seriesOverview({ memoryNote: SERIES_MEMORY })) });

    renderArchive("series");

    const memory = await (await findSidebar()).findByRole("region", { name: "Згадати нотатку" });
    expect(within(memory).getByText("Нотатка про серію")).toBeInTheDocument();
  });

  it("names a rediscovered book note by its place in the series", async () => {
    mockArchive("series", {
      overview: json(
        seriesOverview({
          memoryNote: {
            impressionKey: "memory:note-9:2026-09-18",
            note: makeBookNote({ id: "note-9", text: "Спогад про Месію." }),
            source: {
              authors: [{ id: "author-1", name: "Френк Герберт" }],
              cover: null,
              id: "book-2",
              seriesPosition: 2,
              title: "Месія Дюни",
              type: "book",
            },
          },
        }),
      ),
    });

    renderArchive("series");

    const memory = await (await findSidebar()).findByRole("region", { name: "Згадати нотатку" });
    expect(within(memory).getByText("Книга 2 · Месія Дюни")).toBeInTheDocument();
    expect(within(memory).getByRole("button", { name: "Відкрити нотатку" })).toBeInTheDocument();
  });
});

describe("NotesArchiveView overview failure", () => {
  const overviewError = messages.notes.overview.error;
  const summaryError = messages.common.summaryError;

  it("keeps the books archive and its toolbar and says in the column that the overview failed", async () => {
    mockArchive("books", { overview: failure(500) });

    renderArchive("books");

    expect(await screen.findByText(ARCHIVE_NOTE_TEXT.books)).toBeInTheDocument();
    await waitFor(() => expect(overviewRequests("books")).toHaveLength(1));
    expect(await screen.findByRole("radiogroup", { name: "Швидкі фільтри" })).toBeInTheDocument();
    const column = await screen.findByRole("complementary", { name: "Огляд нотаток" });
    expect(within(column).getByRole("alert")).toHaveTextContent(overviewError);
    expect(within(column).getByRole("button", { name: summaryError.retry })).toBeInTheDocument();
    expect(screen.getAllByText(overviewError)).toHaveLength(1);
    expect(screen.queryByText(messages.common.refetchError)).not.toBeInTheDocument();
  });

  it("asks only for the overview again from its retry and then shows its blocks", async () => {
    let overviewFails = true;
    mockArchive("books", {
      overview: () =>
        overviewFails ? failure(500)() : json({ memoryNote: BOOK_MEMORY, postFinish: null })(),
    });
    renderArchive("books");
    const retry = await (await findSidebar()).findByRole("button", { name: summaryError.retry });
    const listRequestsBefore = requestsTo("/api/notes/books").length;
    const summaryRequestsBefore = requestsTo("/api/notes/books/summary").length;

    overviewFails = false;
    await userEvent.click(retry);

    expect(
      await (await findSidebar()).findByRole("region", { name: "Згадати нотатку" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(overviewError)).not.toBeInTheDocument();
    expect(overviewRequests("books")).toHaveLength(2);
    expect(requestsTo("/api/notes/books")).toHaveLength(listRequestsBefore);
    expect(requestsTo("/api/notes/books/summary")).toHaveLength(summaryRequestsBefore);
  });

  it("returns focus to the column retry when the overview fails again", async () => {
    const retryReply = heldReply(failure(500));
    mockArchive("books", {
      overview: () => (overviewRequests("books").length > 1 ? retryReply.reply() : failure(500)()),
    });
    renderArchive("books");

    await userEvent.click(
      await (await findSidebar()).findByRole("button", { name: summaryError.retry }),
    );
    await retryReply.release();

    await waitFor(() =>
      expect(sidebar().getByRole("button", { name: summaryError.retry })).toHaveFocus(),
    );
  });

  it("leaves focus where the reader moved it while the overview retried", async () => {
    const retryReply = heldReply(failure(500));
    mockArchive("books", {
      overview: () => (overviewRequests("books").length > 1 ? retryReply.reply() : failure(500)()),
    });
    renderArchive("books");
    const search = await screen.findByLabelText("Пошук у нотатках книг");
    await userEvent.click(
      await (await findSidebar()).findByRole("button", { name: summaryError.retry }),
    );

    act(() => search.focus());
    await retryReply.release();

    expect(await sidebar().findByRole("button", { name: summaryError.retry })).not.toHaveFocus();
    expect(search).toHaveFocus();
  });

  it("moves focus to the results when a retried overview comes back without blocks", async () => {
    mockArchive("books", {
      overview: () =>
        overviewRequests("books").length > 1 ? json(EMPTY_BOOK_OVERVIEW)() : failure(500)(),
    });
    renderArchive("books");

    await userEvent.click(
      await (await findSidebar()).findByRole("button", { name: summaryError.retry }),
    );

    await waitFor(() =>
      expect(
        screen.queryByRole("complementary", { name: "Огляд нотаток" }),
      ).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(screen.getByRole("heading", { level: 2, name: "Список нотаток" })).toHaveFocus(),
    );
  });

  it("shows the overview error inside the phone drawer and recovers there", async () => {
    stubViewport("narrow");
    let overviewFails = true;
    mockArchive("books", {
      overview: () =>
        overviewFails ? failure(500)() : json({ memoryNote: BOOK_MEMORY, postFinish: null })(),
    });
    renderArchive("books");
    await waitFor(() => expect(overviewRequests("books")).toHaveLength(1));

    await userEvent.click(await screen.findByRole("button", { name: "Огляд нотаток" }));
    const drawer = await screen.findByRole("dialog", { name: "Огляд нотаток" });
    expect(await within(drawer).findByText(overviewError)).toBeInTheDocument();

    overviewFails = false;
    await userEvent.click(within(drawer).getByRole("button", { name: summaryError.retry }));

    expect(await within(drawer).findByRole("region", { name: "Згадати нотатку" })).toBeVisible();
    expect(within(drawer).queryByText(overviewError)).not.toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: "Огляд нотаток" })).not.toBeInTheDocument();
  });

  it("keeps the phone drawer open while the overview retries after the summary failed too", async () => {
    stubViewport("narrow");
    let answerRetry: () => void = () => undefined;
    const retryAnswered = new Promise<void>((resolve) => {
      answerRetry = resolve;
    });
    mockArchive("books", {
      overview: () =>
        overviewRequests("books").length > 1
          ? retryAnswered.then(() => failure(500)())
          : failure(500)(),
      summary: failure(500),
    });
    renderArchive("books");
    expect(await screen.findByText(summaryError.title)).toBeInTheDocument();
    await waitFor(() => expect(overviewRequests("books")).toHaveLength(1));

    await userEvent.click(await screen.findByRole("button", { name: "Огляд нотаток" }));
    const drawer = await screen.findByRole("dialog", { name: "Огляд нотаток" });
    await userEvent.click(await within(drawer).findByRole("button", { name: summaryError.retry }));

    expect(screen.getByRole("dialog", { name: "Огляд нотаток" })).toBe(drawer);
    await act(async () => answerRetry());
    expect(await within(drawer).findByRole("alert")).toHaveTextContent(overviewError);
  });

  it("keeps the phone drawer open when the summary fails while the drawer loads", async () => {
    stubViewport("narrow");
    const summaryReply = heldReply(failure(500));
    const overviewReply = heldReply(json({ memoryNote: BOOK_MEMORY, postFinish: null }));
    mockArchive("books", { overview: overviewReply.reply, summary: summaryReply.reply });
    renderArchive("books");

    await userEvent.click(await screen.findByRole("button", { name: "Огляд нотаток" }));
    const drawer = await screen.findByRole("dialog", { name: "Огляд нотаток" });
    await summaryReply.release();
    expect(await screen.findByText(summaryError.title)).toBeInTheDocument();

    expect(screen.getByRole("dialog", { name: "Огляд нотаток" })).toBe(drawer);
    await overviewReply.release();
    expect(await within(drawer).findByRole("region", { name: "Згадати нотатку" })).toBeVisible();
  });

  it("returns focus to the drawer retry when the overview fails again", async () => {
    stubViewport("narrow");
    const retryReply = heldReply(failure(500));
    mockArchive("books", {
      overview: () => (overviewRequests("books").length > 1 ? retryReply.reply() : failure(500)()),
    });
    renderArchive("books");
    await waitFor(() => expect(overviewRequests("books")).toHaveLength(1));

    await userEvent.click(await screen.findByRole("button", { name: "Огляд нотаток" }));
    const drawer = await screen.findByRole("dialog", { name: "Огляд нотаток" });
    await userEvent.click(await within(drawer).findByRole("button", { name: summaryError.retry }));
    await retryReply.release();

    await waitFor(() =>
      expect(within(drawer).getByRole("button", { name: summaryError.retry })).toHaveFocus(),
    );
    expect(screen.getByRole("dialog", { name: "Огляд нотаток" })).toBe(drawer);
  });

  it("closes the phone drawer and focuses the results when a retry finds no blocks after the summary failed", async () => {
    stubViewport("narrow");
    mockArchive("books", {
      overview: () =>
        overviewRequests("books").length > 1 ? json(EMPTY_BOOK_OVERVIEW)() : failure(500)(),
      summary: failure(500),
    });
    renderArchive("books");
    expect(await screen.findByText(summaryError.title)).toBeInTheDocument();
    await waitFor(() => expect(overviewRequests("books")).toHaveLength(1));

    await userEvent.click(await screen.findByRole("button", { name: "Огляд нотаток" }));
    const drawer = await screen.findByRole("dialog", { name: "Огляд нотаток" });
    await userEvent.click(await within(drawer).findByRole("button", { name: summaryError.retry }));
    await waitFor(() => expect(drawer).toHaveAttribute("data-state", "closed"));
    fireEvent.animationEnd(drawer);

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Огляд нотаток" })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("heading", { level: 2, name: "Список нотаток" })).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Огляд нотаток" })).not.toBeInTheDocument();
  });

  it("keeps the overview with one refresh notice in the phone drawer when its refetch fails", async () => {
    stubViewport("narrow");
    let overviewFails = false;
    mockArchive("books", {
      overview: () =>
        overviewFails ? failure(500)() : json({ memoryNote: BOOK_MEMORY, postFinish: null })(),
    });
    const { queryClient } = renderArchive("books");
    await waitFor(() => expect(overviewRequests("books")).toHaveLength(1));

    overviewFails = true;
    await act(() => queryClient.invalidateQueries({ queryKey: notesKeys.bookOverview() }));
    await waitFor(() => expect(overviewRequests("books")).toHaveLength(2));
    await userEvent.click(await screen.findByRole("button", { name: "Огляд нотаток" }));
    const drawer = await screen.findByRole("dialog", { name: "Огляд нотаток" });

    expect(await within(drawer).findByText(messages.common.refetchError)).toBeInTheDocument();
    expect(screen.getAllByText(messages.common.refetchError)).toHaveLength(1);
    expect(within(drawer).getByRole("region", { name: "Згадати нотатку" })).toBeVisible();
    expect(within(drawer).queryByText(overviewError)).not.toBeInTheDocument();
  });

  it("still opens the create dialog when the overview fails", async () => {
    mockArchive("books", { overview: failure(500) });

    renderArchive("books");

    await waitFor(() => expect(overviewRequests("books")).toHaveLength(1));
    await userEvent.click(screen.getByRole("button", { name: "Додати нотатку" }));

    expect(await screen.findByRole("dialog", { name: "Додати нотатку" })).toBeInTheDocument();
  });

  it("keeps the series archive on screen and the overview error in the column when the overview fails", async () => {
    mockArchive("series", { overview: failure(500) });

    renderArchive("series");

    expect(await screen.findByText(ARCHIVE_NOTE_TEXT.series)).toBeInTheDocument();
    await waitFor(() => expect(overviewRequests("series")).toHaveLength(1));
    expect((await findSidebar()).getByRole("alert")).toHaveTextContent(overviewError);
  });
});

describe("NotesArchiveView rediscovery impressions", () => {
  it("records the impression once the rediscovered note is half on screen", async () => {
    mockArchive("books", { overview: json({ memoryNote: BOOK_MEMORY, postFinish: null }) });

    renderArchive("books");
    const memory = await (await findSidebar()).findByRole("region", { name: "Згадати нотатку" });
    await reportVisibility(true, memory);

    await waitFor(() =>
      expect(impressionBodies()).toEqual([{ impressionKey: BOOK_MEMORY.impressionKey }]),
    );
    expect(visibilityObservers.map(({ options }) => options?.threshold)).toContain(0.5);
  });

  it("records nothing while the rediscovered note stays off screen", async () => {
    mockArchive("books", { overview: json({ memoryNote: BOOK_MEMORY, postFinish: null }) });

    renderArchive("books");
    await reportVisibility(
      false,
      await (await findSidebar()).findByRole("region", { name: "Згадати нотатку" }),
    );

    expect(impressionBodies()).toEqual([]);
  });

  it("records the impression once when the note shows on desktop and then in the phone drawer", async () => {
    const viewport = stubViewport("wide");
    mockArchive("books", { overview: json({ memoryNote: BOOK_MEMORY, postFinish: null }) });

    renderArchive("books");
    await reportVisibility(
      true,
      await (await findSidebar()).findByRole("region", { name: "Згадати нотатку" }),
    );
    await waitFor(() => expect(impressionBodies()).toHaveLength(1));

    await viewport.narrow();
    await userEvent.click(screen.getByRole("button", { name: "Огляд нотаток" }));
    const drawer = await screen.findByRole("dialog", { name: "Огляд нотаток" });
    await reportVisibility(
      true,
      await within(drawer).findByRole("region", { name: "Згадати нотатку" }),
    );

    expect(impressionBodies()).toEqual([{ impressionKey: BOOK_MEMORY.impressionKey }]);
  });
});

describe("NotesArchiveView post-finish recap", () => {
  const NOISY_URL = `?sort=oldest&view=list&filter=favorite&q=${encodeURIComponent("пустеля")}&author=${IDS.otherAuthor}`;

  it("marks the recap of the finished reading cycle as reviewed", async () => {
    const { onUrlUpdate } = trackUrl();
    mockArchive("books", {
      overview: json({ memoryNote: null, postFinish: POST_FINISH }),
      review: noContent,
    });

    renderArchive("books", NOISY_URL, onUrlUpdate);
    await clickPostFinishCta();

    await waitFor(() => expect(reviewBodies()).toEqual([{ readingCycleId: IDS.readingCycle }]));
  });

  it("waits for the review to answer before narrowing the archive to the finished book", async () => {
    const { events, onUrlUpdate } = trackUrl();
    let answerReview: (response: Response) => void = () => undefined;
    mockArchive("books", {
      overview: json({ memoryNote: null, postFinish: POST_FINISH }),
      review: () =>
        new Promise<Response>((resolve) => {
          answerReview = resolve;
        }),
    });

    renderArchive("books", NOISY_URL, onUrlUpdate);
    await clickPostFinishCta();
    await waitFor(() => expect(reviewBodies()).toHaveLength(1));
    await act(() => new Promise((resolve) => setTimeout(resolve, 200)));

    expect(openedBook(events)).toBeNull();
    await act(async () => answerReview(new Response(null, { status: 204 })));
    await waitFor(() => expect(openedBook(events)).toBe(IDS.finishedBook));
  });

  it("keeps only the book, the sort and the view in the link it opens", async () => {
    const { events, onUrlUpdate } = trackUrl();
    mockArchive("books", {
      overview: json({ memoryNote: null, postFinish: POST_FINISH }),
      review: noContent,
    });

    renderArchive("books", NOISY_URL, onUrlUpdate);
    await clickPostFinishCta();

    await waitFor(() => expect(openedBook(events)).toBe(IDS.finishedBook));
    expect(Object.fromEntries(events.at(-1)?.searchParams ?? [])).toEqual({
      book: IDS.finishedBook,
      sort: "oldest",
      view: "list",
    });
  });

  it("still opens the book notes when the review request fails", async () => {
    const { events, onUrlUpdate } = trackUrl();
    mockArchive("books", {
      overview: json({ memoryNote: null, postFinish: POST_FINISH }),
      review: failure(500),
    });

    renderArchive("books", NOISY_URL, onUrlUpdate);
    await clickPostFinishCta();

    await waitFor(() => expect(openedBook(events)).toBe(IDS.finishedBook));
    expect(reviewBodies()).toHaveLength(1);
  });

  it("still opens the book notes when the review request never answers", async () => {
    const { events, onUrlUpdate } = trackUrl();
    mockArchive("books", {
      overview: json({ memoryNote: null, postFinish: POST_FINISH }),
      review: () => new Promise<Response>(() => undefined),
    });

    renderArchive("books", NOISY_URL, onUrlUpdate);
    await clickPostFinishCta();

    expect(reviewBodies()).toHaveLength(1);
    await waitFor(() => expect(openedBook(events)).toBe(IDS.finishedBook), { timeout: 4000 });
  });

  it("pushes a history entry so Back restores the previous filters", async () => {
    const { events, onUrlUpdate } = trackUrl();
    mockArchive("books", {
      overview: json({ memoryNote: null, postFinish: POST_FINISH }),
      review: noContent,
    });

    renderArchive("books", NOISY_URL, onUrlUpdate);
    await clickPostFinishCta();

    await waitFor(() => expect(openedBook(events)).toBe(IDS.finishedBook));
    expect(events.at(-1)?.options.history).toBe("push");
  });

  it("drops the pending navigation once the archive leaves the screen", async () => {
    const { events, onUrlUpdate } = trackUrl();
    mockArchive("books", {
      overview: json({ memoryNote: null, postFinish: POST_FINISH }),
      review: () => new Promise<Response>(() => undefined),
    });

    const { unmount } = renderArchive("books", NOISY_URL, onUrlUpdate);
    await clickPostFinishCta();
    await waitFor(() => expect(reviewBodies()).toHaveLength(1));
    unmount();
    await act(() => new Promise((resolve) => setTimeout(resolve, 1700)));

    expect(openedBook(events)).toBeNull();
  });
});

describe("NotesArchiveView contextual column", () => {
  it("holds the column with a placeholder while the overview loads on a wide screen", async () => {
    mockArchive("books", { overview: () => new Promise<Response>(() => undefined) });

    renderArchive("books");

    expect(await screen.findByText(ARCHIVE_NOTE_TEXT.books)).toBeInTheDocument();
    expect(contextualPlaceholder()).not.toBeNull();
    expect(screen.queryByRole("complementary", { name: "Огляд нотаток" })).not.toBeInTheDocument();
  });

  it("drops the placeholder once the overview has no blocks", async () => {
    mockArchive("books", { overview: json(EMPTY_BOOK_OVERVIEW) });

    renderArchive("books");

    await waitFor(() => expect(overviewRequests("books")).toHaveLength(1));
    await waitFor(() => expect(contextualPlaceholder()).toBeNull());
  });

  it("keeps the overview with one refresh notice in the column when its refetch fails", async () => {
    let overviewFails = false;
    mockArchive("books", {
      overview: () =>
        overviewFails ? failure(500)() : json({ memoryNote: BOOK_MEMORY, postFinish: null })(),
    });
    const { queryClient } = renderArchive("books");
    expect(
      await (await findSidebar()).findByRole("region", { name: "Згадати нотатку" }),
    ).toBeInTheDocument();

    overviewFails = true;
    await act(() => queryClient.invalidateQueries({ queryKey: notesKeys.bookOverview() }));

    expect(await screen.findByText(messages.common.refetchError)).toBeInTheDocument();
    expect(screen.getAllByText(messages.common.refetchError)).toHaveLength(1);
    expect(sidebar().getByRole("region", { name: "Згадати нотатку" })).toBeInTheDocument();
  });
});

describe("NotesArchiveView rediscovery retry", () => {
  it("records the impression again after a failed attempt", async () => {
    const viewport = stubViewport("wide");
    mockArchive("books", {
      impression: failure(500),
      overview: json({ memoryNote: BOOK_MEMORY, postFinish: null }),
    });

    renderArchive("books");
    await reportVisibility(
      true,
      await (await findSidebar()).findByRole("region", { name: "Згадати нотатку" }),
    );
    await waitFor(() => expect(impressionBodies()).toHaveLength(1));

    await viewport.narrow();
    await userEvent.click(screen.getByRole("button", { name: "Огляд нотаток" }));
    const drawer = await screen.findByRole("dialog", { name: "Огляд нотаток" });
    await reportVisibility(
      true,
      await within(drawer).findByRole("region", { name: "Згадати нотатку" }),
    );

    await waitFor(() => expect(impressionBodies()).toHaveLength(2));
  });
});

describe("NotesArchiveView summary cards", () => {
  it("names the single leading author and book", async () => {
    mockArchive("books", { summary: json(BOOK_SUMMARY) });

    renderArchive("books");

    expect(await summaryMicrofact("Найбільше в одного автора")).toContain("Френк Герберт");
    expect(summaryCardText("Найбільше в одній книзі")).toContain("Дюна");
  });

  it("counts the tied authors instead of naming one", async () => {
    mockArchive("books", {
      summary: json({ ...BOOK_SUMMARY, topAuthor: { leadersCount: 3, name: null, notesCount: 4 } }),
    });

    renderArchive("books");

    expect(await summaryMicrofact("Найбільше в одного автора")).toContain(
      "3 автори мають максимум",
    );
  });

  it("counts the tied books instead of naming one", async () => {
    mockArchive("books", {
      summary: json({ ...BOOK_SUMMARY, topBook: { leadersCount: 2, notesCount: 5, title: null } }),
    });

    renderArchive("books");

    expect(await summaryMicrofact("Найбільше в одній книзі")).toContain("2 книги мають максимум");
  });

  it("says every book holds one note when every book with notes ties at one", async () => {
    mockArchive("books", {
      summary: json({
        ...BOOK_SUMMARY,
        booksWithNotesCount: 7,
        topBook: { leadersCount: 7, notesCount: 1, title: null },
      }),
    });

    renderArchive("books");

    expect(await summaryMicrofact("Найбільше в одній книзі")).toContain(
      "Усі книги з нотатками — по 1 нотатці",
    );
  });

  it("counts the leaders when the single-note tie leaves some books out", async () => {
    mockArchive("books", {
      summary: json({
        ...BOOK_SUMMARY,
        booksWithNotesCount: 9,
        topBook: { leadersCount: 7, notesCount: 1, title: null },
      }),
    });

    renderArchive("books");

    expect(await summaryMicrofact("Найбільше в одній книзі")).toContain("7 книг мають максимум");
  });

  it("counts the tied series on the series page", async () => {
    mockArchive("series", {
      summary: json({
        ...SERIES_SUMMARY,
        topSeries: { leadersCount: 2, name: null, notesCount: 3 },
      }),
    });

    renderArchive("series");

    expect(await summaryMicrofact("Найбільше в одній серії")).toContain("2 серії мають максимум");
  });

  it("shows the summary error card but keeps the archive when the summary fails", async () => {
    mockArchive("books", { summary: failure(500) });

    renderArchive("books");

    expect(await screen.findByText(ARCHIVE_NOTE_TEXT.books)).toBeInTheDocument();
    expect(await screen.findByText(messages.common.summaryError.title)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: messages.common.summaryError.retry }),
    ).toBeInTheDocument();
    expect(requestsTo("/api/notes/books/summary")).toHaveLength(1);
    expect(summaryCards()).toHaveLength(0);
  });

  it("requests the summary again when retry is clicked on the summary error card", async () => {
    mockArchive("books", { summary: failure(500) });
    renderArchive("books");

    await userEvent.click(
      await screen.findByRole("button", { name: messages.common.summaryError.retry }),
    );

    await waitFor(() => expect(requestsTo("/api/notes/books/summary")).toHaveLength(2));
  });
});

describe("NotesArchiveView results status", () => {
  it("reads the notes with their noun in exactly one status", async () => {
    const fiveNotes = Array.from({ length: 5 }, (_, index) =>
      makeBookNote({ id: `note-${index + 1}`, text: `Нотатка архіву ${index + 1}` }),
    );
    mockArchive("books", { list: json(notesPage(fiveNotes)) });

    renderArchive("books");

    expect(await screen.findByText("5 нотаток")).toBeInTheDocument();
    expect(screen.getAllByText("5 нотаток")).toHaveLength(1);
    expect(statusesReading("5 нотаток")).toHaveLength(1);
  });

  it("swaps the count for the updating label while another quick filter loads", async () => {
    const loadedList = json(notesPage([archiveBookNote()]));
    mockArchive("books", {
      list: (url) =>
        url.includes("filter=pinned") ? new Promise<Response>(() => undefined) : loadedList(),
    });
    renderArchive("books");
    await waitFor(() => expect(statusesReading("1 нотатка")).toHaveLength(1));

    await userEvent.click(screen.getByRole("radio", { name: /^Закріплені/ }));
    await waitFor(() =>
      expect(requestsTo("/api/notes/books").at(-1)?.url).toContain("filter=pinned"),
    );

    await waitFor(() => expect(statusesReading(RESULTS.updating)).toHaveLength(1));
    expect(statusesReading(RESULTS.updating)[0]).toHaveAttribute("aria-live", "polite");
    expect(statusesReading("1 нотатка")).toEqual([]);
  });
});

describe("NotesArchiveView page search", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.stubGlobal("jest", { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("commits a single-digit page number 300 ms after it is typed", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    mockArchive("books");
    const { events, onUrlUpdate } = trackUrl();
    renderArchive("books", "", onUrlUpdate);

    await user.type(await screen.findByLabelText(messages.notes.archive.books.searchLabel), "7");
    await act(() => vi.advanceTimersByTimeAsync(299));
    expect(events.some((event) => event.searchParams.has("q"))).toBe(false);

    await act(() => vi.advanceTimersByTimeAsync(1));
    await waitFor(() => expect(events.at(-1)?.searchParams.get("q")).toBe("7"));
    await waitFor(() =>
      expect(searchParamsOf(requestsTo("/api/notes/books").at(-1)).get("search")).toBe("7"),
    );
  });
});

describe("NotesArchiveView empty base", () => {
  const archive = messages.notes.archive;

  async function waitForEmptyBaseChrome(scope: NotesArchiveScope) {
    await waitFor(() => expect(overviewRequests(scope)).toHaveLength(1));
    await waitFor(() =>
      expect(
        screen.queryByRole("complementary", { name: "Огляд нотаток" }),
      ).not.toBeInTheDocument(),
    );
  }

  it("offers to add the first book when the library has no books", async () => {
    mockEmptyArchive("books", { presence: json(libraryOverview(0)) });
    renderArchive("books");

    expect(
      await screen.findByRole("heading", { name: archive.books.noEntities.title }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: messages.books.firstBook.cta }));

    expect(routerPush).toHaveBeenCalledWith("/books/new");
    expect(screen.queryByRole("dialog", { name: archive.addNote })).not.toBeInTheDocument();
  });

  it("hides the stats, toolbar, sidebar and header action while there are no book notes", async () => {
    mockEmptyArchive("books", { presence: json(libraryOverview(0)) });
    renderArchive("books");

    expect(
      await screen.findByRole("heading", { name: archive.books.noEntities.title }),
    ).toBeInTheDocument();
    await waitForEmptyBaseChrome("books");

    expect(summaryCards()).toHaveLength(0);
    expect(screen.queryByLabelText(archive.books.searchLabel)).not.toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: "Швидкі фільтри" })).not.toBeInTheDocument();
    expect(screen.queryByText("0 нотаток")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: archive.addNote })).not.toBeInTheDocument();
  });

  it("opens the note form from the empty state when the library has books", async () => {
    mockEmptyArchive("books");
    renderArchive("books");

    expect(
      await screen.findByRole("heading", { name: archive.books.empty.title }),
    ).toBeInTheDocument();
    await waitForEmptyBaseChrome("books");
    await userEvent.click(await screen.findByRole("button", { name: archive.addNote }));

    const dialog = await screen.findByRole("dialog", { name: messages.notes.form.createTitle });
    expect(
      within(dialog).getByRole("textbox", { name: messages.notes.form.bookPicker.search }),
    ).toBeInTheDocument();
  });

  it("keeps the toolbar and one create action when a search runs over an archive without notes", async () => {
    mockEmptyArchive("books");
    renderArchive("books", "?q=дракон");

    expect(
      await screen.findByRole("heading", { name: archive.books.empty.title }),
    ).toBeInTheDocument();
    await waitForEmptyBaseChrome("books");

    expect(screen.getByLabelText(archive.books.searchLabel)).toHaveValue("дракон");
    expect(
      screen.queryByRole("heading", { name: archive.emptySearch.title }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: archive.addNote })).toHaveLength(1);
  });

  it("shows the error state when the library check fails and retries that check", async () => {
    let presenceAttempts = 0;
    mockEmptyArchive("books", {
      presence: () => {
        presenceAttempts += 1;
        return presenceAttempts === 1 ? failure(500)() : json(libraryOverview(0))();
      },
    });
    renderArchive("books");

    expect(await screen.findByText(messages.notes.states.errorTitle)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: messages.notes.states.retry }));

    expect(
      await screen.findByRole("heading", { name: archive.books.noEntities.title }),
    ).toBeInTheDocument();
    expect(requestsTo(PATHS.presence.books)).toHaveLength(2);
  });

  it("leads to the series catalog with series copy when there are no series", async () => {
    mockEmptyArchive("series", {
      presence: json(makeSeriesOverview({ topUnfinished: [], totalSeries: 0 })),
    });
    renderArchive("series");

    expect(
      await screen.findByRole("heading", { name: archive.series.noEntities.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(archive.series.noEntities.description)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: archive.series.noEntities.cta }));

    expect(routerPush).toHaveBeenCalledWith("/series");
  });

  it("speaks about series notes and opens the series form when series exist", async () => {
    mockEmptyArchive("series");
    renderArchive("series");

    expect(
      await screen.findByRole("heading", { name: archive.series.empty.title }),
    ).toBeInTheDocument();
    await waitForEmptyBaseChrome("series");
    await userEvent.click(await screen.findByRole("button", { name: archive.addNote }));

    const dialog = await screen.findByRole("dialog", { name: messages.notes.form.createTitle });
    expect(
      within(dialog).getByRole("textbox", { name: messages.notes.form.seriesPicker.search }),
    ).toBeInTheDocument();
  });
});

describe("NotesArchiveView load failures", () => {
  const archive = messages.notes.archive;

  it("keeps a cached empty archive with the refresh banner when a refetch fails", async () => {
    let listAttempts = 0;
    mockArchive("books", {
      list: () => {
        listAttempts += 1;
        return listAttempts === 1 ? json(notesPage([]))() : failure(500)();
      },
    });
    const { queryClient } = renderArchive("books");

    expect(
      await screen.findByRole("heading", { name: archive.books.empty.title }),
    ).toBeInTheDocument();
    await act(() =>
      queryClient.invalidateQueries({ queryKey: notesKeys.archivePart("books", "list") }),
    );

    expect(await screen.findByText(messages.common.refetchError)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: archive.books.empty.title })).toBeInTheDocument();
    expect(screen.queryByText(messages.notes.states.errorTitle)).not.toBeInTheDocument();
  });

  it("shows one error when the notes and the summary both fail and asks for both again", async () => {
    let failing = true;
    mockArchive("books", {
      list: () => (failing ? failure(500)() : json(notesPage([archiveBookNote()]))()),
      summary: () => (failing ? failure(500)() : json(BOOK_SUMMARY)()),
    });
    const { queryClient } = renderArchive("books");
    await waitFor(() =>
      expect(queryClient.getQueryState(notesKeys.archiveSummary("books"))?.status).toBe("error"),
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(messages.notes.states.errorTitle);
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.queryByText(messages.common.summaryError.title)).not.toBeInTheDocument();

    failing = false;
    await userEvent.click(within(alert).getByRole("button", { name: messages.notes.states.retry }));

    expect(await screen.findByText(ARCHIVE_NOTE_TEXT.books)).toBeInTheDocument();
    await waitFor(() => expect(summaryCards().length).toBeGreaterThan(0));
    expect(requestsTo("/api/notes/books/summary")).toHaveLength(2);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("NotesArchiveView empty results", () => {
  const archive = messages.notes.archive;

  it("moves focus to the search input once clearing the search from the empty state brings notes back", async () => {
    const loadedList = json(notesPage([archiveBookNote()]));
    mockArchive("books", {
      list: (url) => (url.includes("search=") ? json(notesPage([]))() : loadedList()),
    });
    renderArchive("books", "?q=дракон");

    await screen.findByRole("heading", { name: archive.emptySearch.title });
    await userEvent.click(lastButtonNamed(archive.toolbar.searchClear));

    await screen.findByText(ARCHIVE_NOTE_TEXT.books);
    await waitFor(() => expect(screen.getByLabelText(archive.books.searchLabel)).toHaveFocus());
  });

  it("moves focus to the search input once resetting every criterion from the empty state brings notes back", async () => {
    const loadedList = json(notesPage([archiveBookNote()]));
    mockArchive("books", {
      list: (url) => (url.includes("category=") ? json(notesPage([]))() : loadedList()),
    });
    renderArchive("books", "?q=дракон&category=plot");

    await screen.findByRole("heading", { name: CONTENT_STATE.combined.title });
    expect(
      screen.queryByRole("heading", { name: archive.emptySearch.title }),
    ).not.toBeInTheDocument();
    await userEvent.click(lastButtonNamed(CONTENT_STATE.clearAllCriteria));

    await screen.findByText(ARCHIVE_NOTE_TEXT.books);
    await waitFor(() => expect(screen.getByLabelText(archive.books.searchLabel)).toHaveFocus());
  });
});

function archiveBookNote(): NoteView {
  return makeBookNote({ id: "note-list", text: ARCHIVE_NOTE_TEXT.books });
}

function archiveSeriesNote(): NoteView {
  return makeSeriesNote({ id: "note-list", text: ARCHIVE_NOTE_TEXT.series });
}

async function clickPostFinishCta() {
  const recap = await (await findSidebar()).findByRole("region", { name: "Після завершення" });
  await userEvent.click(within(recap).getByRole("button", { name: "Переглянути нотатки" }));
}

function contextualPlaceholder(): Nullable<Element> {
  return document.querySelector('[data-slot="notes-contextual-placeholder"]');
}

function failure(status: number): Reply {
  return () => Promise.resolve(new Response("{}", { status }));
}

async function findSidebar() {
  return within(await screen.findByRole("complementary", { name: "Огляд нотаток" }));
}

function heldReply(reply: Reply): { release: () => Promise<void>; reply: Reply } {
  let open: () => void = () => undefined;
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return {
    release: () => act(async () => open()),
    reply: () => opened.then(reply),
  };
}

function impressionBodies(): unknown[] {
  return requests
    .filter(({ method, url }) => method === "POST" && pathnameOf(url) === PATHS.impression)
    .map(({ body }) => body);
}

function json(body: unknown): Reply {
  return () => Promise.resolve(jsonResponse(body));
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function lastButtonNamed(name: string): HTMLElement {
  const button = screen.getAllByRole("button", { name }).at(-1);
  if (button === undefined) throw new Error(`no button named ${name}`);
  return button;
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

function mockArchive(scope: NotesArchiveScope, replies: ArchiveReplies = {}) {
  const defaults = {
    facets: scope === "books" ? BOOK_FACETS : SERIES_FACETS,
    note: scope === "books" ? archiveBookNote() : archiveSeriesNote(),
    overview: scope === "books" ? EMPTY_BOOK_OVERVIEW : seriesOverview(),
    presence: scope === "books" ? libraryOverview(3) : makeSeriesOverview(),
    summary: scope === "books" ? BOOK_SUMMARY : SERIES_SUMMARY,
  };
  const {
    facets = json(defaults.facets),
    impression = noContent,
    list = json(notesPage([defaults.note])),
    overview = json(defaults.overview),
    presence = json(defaults.presence),
    review = noContent,
    summary = json(defaults.summary),
  } = replies;

  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = String(init?.method ?? "GET").toUpperCase();
      requests.push({ body: parseBody(init?.body), method, url });
      const path = pathnameOf(url);

      if (method === "POST" && path === PATHS.impression) return impression();
      if (method === "POST" && path === PATHS.review) return review();
      if (path === `/api/notes/${scope}/summary`) return summary();
      if (path === `/api/notes/${scope}/overview`) return overview();
      if (path === `/api/notes/${scope}/facets`) return facets();
      if (path === `/api/notes/${scope}`) return list(url);
      if (path === PATHS.presence[scope]) return presence();
      if (path === "/api/genres") return json([])();
      if (path === "/api/books" || path === "/api/series") return json(notesPage([]))();
      return Promise.reject(new Error(`unexpected ${method} ${url}`));
    }),
  );
}

function mockEmptyArchive(scope: NotesArchiveScope, replies: ArchiveReplies = {}) {
  mockArchive(scope, {
    list: json(notesPage([])),
    overview: json(
      scope === "books"
        ? { memoryNote: BOOK_MEMORY, postFinish: POST_FINISH }
        : seriesOverview({ memoryNote: SERIES_MEMORY }),
    ),
    summary: json(EMPTY_SUMMARY[scope]),
    ...replies,
  });
}

function noContent(): Promise<Response> {
  return Promise.resolve(new Response(null, { status: 204 }));
}

function notesPage(items: NoteView[]) {
  return {
    items,
    page: 1,
    pagesCount: items.length === 0 ? 0 : 1,
    pageSize: 20,
    totalCount: items.length,
  };
}

function openedBook(events: UrlUpdateEvent[]): Nullable<string> {
  return events.at(-1)?.searchParams.get("book") ?? null;
}

function overviewRequests(scope: NotesArchiveScope): RecordedRequest[] {
  return requestsTo(`/api/notes/${scope}/overview`);
}

function parseBody(body: BodyInit | null | undefined): unknown {
  return typeof body === "string" ? JSON.parse(body) : null;
}

function pathnameOf(url: string): string {
  return new URL(url, "http://localhost").pathname;
}

function renderArchive(
  scope: NotesArchiveScope,
  searchParams = "",
  onUrlUpdate?: OnUrlUpdateFunction,
) {
  return renderWithProviders(
    <NuqsTestingAdapter hasMemory onUrlUpdate={onUrlUpdate} searchParams={searchParams}>
      <NotesArchiveView scope={scope} />
    </NuqsTestingAdapter>,
  );
}

async function reportVisibility(isIntersecting: boolean, element: Element) {
  await act(async () => {
    for (const observer of visibilityObservers) {
      if (!observer.active || !observer.elements.includes(element)) continue;
      const entry = { isIntersecting, target: element } as IntersectionObserverEntry;
      observer.callback([entry], {} as IntersectionObserver);
    }
  });
}

function requestsTo(path: string): RecordedRequest[] {
  return requests.filter(({ url }) => pathnameOf(url) === path);
}

function reviewBodies(): unknown[] {
  return requests
    .filter(({ method, url }) => method === "POST" && pathnameOf(url) === PATHS.review)
    .map(({ body }) => body);
}

function searchParamsOf(request: RecordedRequest | undefined): URLSearchParams {
  if (request === undefined) throw new Error("the request was never made");
  return new URL(request.url, "http://localhost").searchParams;
}

function seriesOverview(overrides: Partial<SeriesNotesOverviewView> = {}): SeriesNotesOverviewView {
  return { beforeNextBook: null, memoryNote: null, ...overrides };
}

function sidebar() {
  return within(screen.getByRole("complementary", { name: "Огляд нотаток" }));
}

function sidebarRegionNames(): string[] {
  return sidebar()
    .getAllByRole("heading", { level: 2 })
    .map((heading) => (heading.textContent ?? "").trim());
}

function statusesReading(text: string): HTMLElement[] {
  return screen.queryAllByRole("status").filter((element) => element.textContent === text);
}

function stubViewport(initial: "narrow" | "wide") {
  let isWide = initial === "wide";
  const listeners = new Set<() => void>();

  vi.stubGlobal("matchMedia", (media: string) => ({
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    get matches() {
      return isWide;
    },
    media,
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  }));

  return {
    narrow: () =>
      act(() => {
        isWide = false;
        for (const listener of listeners) listener();
      }),
  };
}

function summaryCards(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('[data-slot="stat-card"]')];
}

function summaryCardText(label: string): string {
  const card = summaryCards().find((element) => within(element).queryByText(label) !== null);
  if (card === undefined) throw new Error(`no summary card labelled ${label}`);
  return card.textContent ?? "";
}

async function summaryMicrofact(label: string): Promise<string> {
  await waitFor(() => expect(summaryCards()).toHaveLength(4));
  return summaryCardText(label);
}

function trackUrl() {
  const events: UrlUpdateEvent[] = [];
  const onUrlUpdate: OnUrlUpdateFunction = (event) => {
    events.push(event);
  };
  return { events, onUrlUpdate };
}
