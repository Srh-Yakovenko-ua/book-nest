import "@testing-library/jest-dom/vitest";

import type { ComponentProps } from "react";

import { createRef } from "react";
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

import type { NotesArchiveListState } from "../model/notes-archive-list-state";

import { makeBookNote } from "../model/notes.fixtures";
import { useBookNotesEmptyCopy } from "../model/use-book-notes-empty-copy";
import { NotesArchiveContent } from "./notes-archive-content";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

const viewport = mockIntersectionObserver();

const archive = messages.notes.archive;
const clearAll = messages.common.filters.clearAll;
const contentState = messages.common.contentState;

const LOADED_NOTE = makeBookNote({ id: "note-1", text: "Завантажена нотатка." });
const NEXT_PAGE_NOTE = makeBookNote({ id: "note-2", text: "Нотатка з наступної сторінки." });

function readyState(
  overrides: Partial<Extract<NotesArchiveListState, { kind: "ready" }>> = {},
): NotesArchiveListState {
  return {
    isRefreshing: false,
    kind: "ready",
    nextPage: "none",
    notes: [LOADED_NOTE],
    ...overrides,
  };
}

function renderContent(
  state: NotesArchiveListState,
  view: ComponentProps<typeof NotesArchiveContent>["view"] = "grid",
) {
  const handlers = {
    onAddNote: vi.fn(),
    onClearFilters: vi.fn(),
    onClearSearch: vi.fn(),
    onLoadMore: vi.fn(),
    onRetry: vi.fn(),
  };
  renderWithProviders(<NotesArchiveContent {...handlers} state={state} view={view} />);
  return handlers;
}

describe("NotesArchiveContent columns", () => {
  it("splits the grid view in two by the width of its own container", () => {
    renderContent(readyState({ notes: [LOADED_NOTE, NEXT_PAGE_NOTE] }), "grid");

    const list = screen.getByRole("list");
    expect(list).toHaveClass("grid-cols-1", "@xl:grid-cols-2");
    expect(list.parentElement).toHaveClass("@container");
  });

  it("lays the loading placeholders out on the same columns as the grid view", () => {
    renderContent({ kind: "loading" }, "grid");
    renderContent(readyState(), "grid");

    const skeleton = screen.getByLabelText("Завантажуємо нотатки...");
    expect(skeleton).toHaveClass("@container");
    expect(skeleton.firstElementChild).toHaveClass("@xl:grid-cols-2");
    expect(skeleton.firstElementChild?.className).toBe(screen.getByRole("list").className);
  });

  it("stacks the loading placeholders in one column for the list view", () => {
    renderContent({ kind: "loading" }, "list");

    const grid = screen.getByLabelText("Завантажуємо нотатки...").firstElementChild;
    expect(grid).toHaveClass("grid-cols-1");
    expect(grid).not.toHaveClass("@xl:grid-cols-2");
  });
});

describe("NotesArchiveContent", () => {
  it("shows placeholders without inventing notes while the first page loads", () => {
    renderContent({ kind: "loading" });

    expect(screen.getByLabelText("Завантажуємо нотатки...")).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
  });

  it("marks every card with its note id so a scroll position can find it again", () => {
    renderContent(readyState({ notes: [LOADED_NOTE, NEXT_PAGE_NOTE] }));

    expect(
      screen.getAllByRole("listitem").map((item) => item.getAttribute("data-note-id")),
    ).toEqual([LOADED_NOTE.id, NEXT_PAGE_NOTE.id]);
  });

  it("invites the first note when the library is empty", async () => {
    const { onAddNote } = renderContent({ kind: "empty", reason: "library" });

    expect(screen.getByText(archive.empty.title)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Додати нотатку" }));

    expect(onAddNote).toHaveBeenCalledOnce();
  });

  it("offers to clear only the search when a search finds nothing", async () => {
    const { onClearFilters, onClearSearch } = renderContent({ kind: "empty", reason: "search" });

    expect(screen.getByText(archive.emptySearch.title)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Додати нотатку" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: archive.toolbar.searchClear }));

    expect(onClearSearch).toHaveBeenCalledOnce();
    expect(onClearFilters).not.toHaveBeenCalled();
  });

  it("offers to reset the filters when the filters leave nothing", async () => {
    const { onClearFilters } = renderContent({ kind: "empty", reason: "filters" });

    expect(screen.getByText(archive.emptyFilters.title)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: clearAll }));

    expect(onClearFilters).toHaveBeenCalledOnce();
  });

  it("offers to clear every criterion when the search and the filters together leave nothing", async () => {
    const { onClearFilters, onClearSearch } = renderContent({ kind: "empty", reason: "combined" });

    expect(screen.getByText(contentState.combined.title)).toBeInTheDocument();
    expect(screen.getByText(contentState.combined.description)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: archive.toolbar.searchClear }),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: contentState.clearAllCriteria }));

    expect(onClearFilters).toHaveBeenCalledOnce();
    expect(onClearSearch).not.toHaveBeenCalled();
  });

  it("explains why the character filter leaves no spoiler notes", async () => {
    const { onClearFilters } = renderContent({ kind: "empty", reason: "spoilerCharacters" });

    expect(
      screen.getByText("Спойлерні нотатки не фільтруються за персонажами"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Фільтр за персонажами показує лише нотатки без спойлерів/),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: clearAll }));

    expect(onClearFilters).toHaveBeenCalledOnce();
  });

  it("retries the first page after it fails", async () => {
    const { onRetry } = renderContent({ kind: "error" });

    expect(screen.getByRole("alert")).toHaveTextContent("Не вдалося завантажити нотатки.");
    await userEvent.click(screen.getByRole("button", { name: "Оновити" }));

    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("keeps the loaded notes and retries only the next page when it fails", async () => {
    const { onLoadMore, onRetry } = renderContent(readyState({ nextPage: "error" }));

    expect(screen.getByText("Завантажена нотатка.")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Не вдалося завантажити наступні нотатки.");
    await userEvent.click(screen.getByRole("button", { name: "Повторити" }));

    expect(onLoadMore).toHaveBeenCalledOnce();
    expect(onRetry).not.toHaveBeenCalled();
  });

  it("loads the next page as the sentinel reaches the viewport", () => {
    const { onLoadMore } = renderContent(readyState({ nextPage: "idle" }));

    viewport.enterViewport();

    expect(onLoadMore).toHaveBeenCalledOnce();
  });

  it("leaves the next page alone at the sentinel while auto loading is held", () => {
    const handlers = {
      onAddNote: vi.fn(),
      onClearFilters: vi.fn(),
      onClearSearch: vi.fn(),
      onLoadMore: vi.fn(),
      onRetry: vi.fn(),
    };
    renderWithProviders(
      <NotesArchiveContent
        {...handlers}
        autoLoad={false}
        state={readyState({ nextPage: "idle" })}
        view="grid"
      />,
    );

    viewport.enterViewport();

    expect(handlers.onLoadMore).not.toHaveBeenCalled();
  });

  it("announces the next page instead of asking for it again while it loads", () => {
    const { onLoadMore } = renderContent(readyState({ nextPage: "loading" }));

    viewport.enterViewport();

    expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByText("Завантажуємо ще...")).toBeInTheDocument();
    expect(onLoadMore).not.toHaveBeenCalled();
  });

  it("drops the sentinel once every note is shown", () => {
    renderContent(readyState());

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("moves focus to the first newly loaded note once the last page arrives", () => {
    const handlers = {
      onAddNote: vi.fn(),
      onClearFilters: vi.fn(),
      onClearSearch: vi.fn(),
      onLoadMore: vi.fn(),
      onRetry: vi.fn(),
    };
    const { rerender } = renderWithProviders(
      <NotesArchiveContent {...handlers} state={readyState({ nextPage: "idle" })} view="grid" />,
    );

    viewport.enterViewport();
    rerender(
      <NotesArchiveContent
        {...handlers}
        state={readyState({ nextPage: "none", notes: [LOADED_NOTE, NEXT_PAGE_NOTE] })}
        view="grid"
      />,
    );

    const [, firstNewLink] = screen.getAllByRole("link", { name: "Дюна" });
    expect(firstNewLink).toHaveFocus();
    expect(handlers.onLoadMore).toHaveBeenCalledOnce();
  });

  it("moves focus to the first newly loaded note while more pages remain", () => {
    const handlers = {
      onAddNote: vi.fn(),
      onClearFilters: vi.fn(),
      onClearSearch: vi.fn(),
      onLoadMore: vi.fn(),
      onRetry: vi.fn(),
    };
    const { rerender } = renderWithProviders(
      <NotesArchiveContent {...handlers} state={readyState({ nextPage: "idle" })} view="list" />,
    );

    viewport.enterViewport();
    rerender(
      <NotesArchiveContent {...handlers} state={readyState({ nextPage: "loading" })} view="list" />,
    );
    rerender(
      <NotesArchiveContent
        {...handlers}
        state={readyState({ nextPage: "idle", notes: [LOADED_NOTE, NEXT_PAGE_NOTE] })}
        view="list"
      />,
    );

    const [, firstNewLink] = screen.getAllByRole("link", { name: "Дюна" });
    expect(firstNewLink).toHaveFocus();
    expect(screen.getByRole("status")).not.toHaveAttribute("aria-busy", "true");
  });
});

describe("NotesArchiveContent in the book notes tab", () => {
  function BookNotesContent(props: Omit<ComponentProps<typeof NotesArchiveContent>, "emptyCopy">) {
    return <NotesArchiveContent {...props} emptyCopy={useBookNotesEmptyCopy()} />;
  }

  function bookHandlers() {
    return {
      onAddNote: vi.fn(),
      onClearFilters: vi.fn(),
      onClearSearch: vi.fn(),
      onLoadMore: vi.fn(),
      onRetry: vi.fn(),
    };
  }

  it("stacks the embedded cards in one column without repeating the book", () => {
    renderWithProviders(
      <BookNotesContent
        {...bookHandlers()}
        state={readyState({ notes: [LOADED_NOTE, NEXT_PAGE_NOTE] })}
        view="embedded"
      />,
    );

    const list = screen.getByRole("list");
    expect(list).toHaveClass("grid-cols-1");
    expect(list).not.toHaveClass("@xl:grid-cols-2");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.queryByRole("link", { name: "Дюна" })).not.toBeInTheDocument();
  });

  it("leaves focus in place when the next page arrives and focus is opted out", () => {
    const handlers = bookHandlers();
    const { rerender } = renderWithProviders(
      <BookNotesContent
        {...handlers}
        loadMoreFocus="none"
        state={readyState({ nextPage: "idle" })}
        view="embedded"
      />,
    );

    viewport.enterViewport();
    rerender(
      <BookNotesContent
        {...handlers}
        loadMoreFocus="none"
        state={readyState({ nextPage: "idle", notes: [LOADED_NOTE, NEXT_PAGE_NOTE] })}
        view="embedded"
      />,
    );

    expect(handlers.onLoadMore).toHaveBeenCalledOnce();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(document.body).toHaveFocus();
  });

  it("keeps focus off the retry button when a background page fails and focus is opted out", () => {
    renderWithProviders(
      <BookNotesContent
        {...bookHandlers()}
        loadMoreFocus="none"
        state={readyState({ nextPage: "error" })}
        view="embedded"
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Не вдалося завантажити наступні нотатки.");
    expect(screen.getByRole("button", { name: "Повторити" })).not.toHaveFocus();
  });

  it("moves focus to the first new card after a keyboard retry even when focus is opted out", async () => {
    const handlers = bookHandlers();
    const { rerender } = renderWithProviders(
      <BookNotesContent
        {...handlers}
        loadMoreFocus="none"
        state={readyState({ nextPage: "error" })}
        view="embedded"
      />,
    );

    screen.getByRole("button", { name: "Повторити" }).focus();
    await userEvent.keyboard("{Enter}");
    rerender(
      <BookNotesContent
        {...handlers}
        loadMoreFocus="none"
        state={readyState({ nextPage: "loading" })}
        view="embedded"
      />,
    );
    rerender(
      <BookNotesContent
        {...handlers}
        loadMoreFocus="none"
        state={readyState({ nextPage: "none", notes: [LOADED_NOTE, NEXT_PAGE_NOTE] })}
        view="embedded"
      />,
    );

    expect(handlers.onLoadMore).toHaveBeenCalledOnce();
    const [, firstNewItem] = screen.getAllByRole("listitem");
    expect(firstNewItem?.contains(document.activeElement)).toBe(true);
  });

  it("still focuses the first new embedded card unless focus is opted out", () => {
    const handlers = bookHandlers();
    const { rerender } = renderWithProviders(
      <BookNotesContent {...handlers} state={readyState({ nextPage: "idle" })} view="embedded" />,
    );

    viewport.enterViewport();
    rerender(
      <BookNotesContent
        {...handlers}
        state={readyState({ nextPage: "idle", notes: [LOADED_NOTE, NEXT_PAGE_NOTE] })}
        view="embedded"
      />,
    );

    const [, firstNewItem] = screen.getAllByRole("listitem");
    expect(firstNewItem?.contains(document.activeElement)).toBe(true);
  });

  it("tells a book without notes it has none and leaves the add action to the tab header", () => {
    renderWithProviders(
      <BookNotesContent
        {...bookHandlers()}
        state={{ kind: "empty", reason: "library" }}
        view="embedded"
      />,
    );

    expect(screen.getByText("У цієї книги ще немає нотаток.")).toBeInTheDocument();
    expect(screen.queryByText(archive.empty.title)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Додати нотатку" })).not.toBeInTheDocument();
  });

  it("clears only the search when the search finds nothing", async () => {
    const handlers = bookHandlers();
    renderWithProviders(
      <BookNotesContent
        {...handlers}
        state={{ kind: "empty", reason: "search" }}
        view="embedded"
      />,
    );

    expect(screen.getByText(messages.notes.bookTab.emptySearch.title)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Очистити пошук" }));

    expect(handlers.onClearSearch).toHaveBeenCalledOnce();
    expect(handlers.onClearFilters).not.toHaveBeenCalled();
  });

  it("resets the filters when the filters leave nothing", async () => {
    const handlers = bookHandlers();
    renderWithProviders(
      <BookNotesContent
        {...handlers}
        state={{ kind: "empty", reason: "filters" }}
        view="embedded"
      />,
    );

    expect(screen.getByText(messages.notes.bookTab.emptyFilters.title)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: clearAll }));

    expect(handlers.onClearFilters).toHaveBeenCalledOnce();
    expect(handlers.onClearSearch).not.toHaveBeenCalled();
  });

  it("resets every criterion when the search and the filters together leave nothing", async () => {
    const handlers = bookHandlers();
    renderWithProviders(
      <BookNotesContent
        {...handlers}
        state={{ kind: "empty", reason: "combined" }}
        view="embedded"
      />,
    );

    expect(screen.getByText(messages.notes.bookTab.emptyCriteria.title)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Очистити пошук" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: clearAll }));

    expect(handlers.onClearFilters).toHaveBeenCalledOnce();
    expect(handlers.onClearSearch).not.toHaveBeenCalled();
  });
});

describe("NotesArchiveContent focus after a deletion", () => {
  const fetchMock = vi.fn();
  const RESULTS_HEADING = "Results";

  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const deletedNoteId = /\/api\/notes\/([^/?]+)$/.exec(String(input))?.[1];
      if (init?.method !== "DELETE" || deletedNoteId === undefined) {
        return Promise.reject(new Error(`unexpected fetch: ${String(input)}`));
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            deletedAt: "2026-12-19T10:00:00.000Z",
            noteId: deletedNoteId,
            purgeAt: "2027-01-18T10:00:00.000Z",
          }),
          { headers: { "Content-Type": "application/json" }, status: 200 },
        ),
      );
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function showNotes(notes: Extract<NotesArchiveListState, { kind: "ready" }>["notes"]) {
    const heading = createRef<HTMLHeadingElement>();
    renderWithProviders(
      <>
        <h2 ref={heading} tabIndex={-1}>
          {RESULTS_HEADING}
        </h2>
        <NotesArchiveContent
          deleteFocusFallbackRef={heading}
          onAddNote={vi.fn()}
          onClearFilters={vi.fn()}
          onClearSearch={vi.fn()}
          onLoadMore={vi.fn()}
          onRetry={vi.fn()}
          state={readyState({ notes })}
          view="grid"
        />
      </>,
    );
  }

  async function deleteThrough(actions: HTMLElement | undefined) {
    if (actions === undefined) throw new Error("no actions menu for this note");
    await userEvent.click(actions);
    await userEvent.click(
      await screen.findByRole("menuitem", { name: messages.notes.actions.delete }),
    );
    const confirmation = await screen.findByRole("alertdialog");
    await userEvent.click(
      within(confirmation).getByRole("button", { name: messages.notes.deleteDialog.confirm }),
    );
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  }

  it("moves focus to the next card once a note is deleted", async () => {
    showNotes([LOADED_NOTE, NEXT_PAGE_NOTE]);
    const [firstActions] = screen.getAllByRole("button", { name: messages.notes.card.menu });

    await deleteThrough(firstActions);

    const [, nextCardLink] = screen.getAllByRole("link", { name: "Дюна" });
    await waitFor(() => expect(nextCardLink).toHaveFocus());
  });

  it("moves focus to the previous card once the last note in the list is deleted", async () => {
    showNotes([LOADED_NOTE, NEXT_PAGE_NOTE]);
    const [, lastActions] = screen.getAllByRole("button", { name: messages.notes.card.menu });

    await deleteThrough(lastActions);

    const [previousCardLink] = screen.getAllByRole("link", { name: "Дюна" });
    await waitFor(() => expect(previousCardLink).toHaveFocus());
  });

  it("moves focus to the results heading once the only note is deleted", async () => {
    showNotes([LOADED_NOTE]);
    const [onlyActions] = screen.getAllByRole("button", { name: messages.notes.card.menu });

    await deleteThrough(onlyActions);

    await waitFor(() =>
      expect(screen.getByRole("heading", { level: 2, name: RESULTS_HEADING })).toHaveFocus(),
    );
  });
});
