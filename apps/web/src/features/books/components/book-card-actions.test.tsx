import { describe, expect, it, vi } from "vitest";

import { readingStatuses } from "@/lib/book-status";
import { statusEntry } from "@/lib/book-status.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import type { LibraryActions } from "../model/book-card-actions";
import type { LibraryBook } from "../model/library-book";

import { BookCardActions } from "./book-card-actions";

const library = messages.books.library;
const TITLE = "Тіні забутих предків";
const HEART_NAME = library.actions.favoriteName.replace("{title}", TITLE);

const actions: LibraryActions = {
  isBookPending: () => false,
  onAddTags: vi.fn(),
  onAddToList: vi.fn(),
  onAddToQueue: vi.fn(),
  onChangeOwnership: vi.fn(),
  onChangeReadingStatus: vi.fn(),
  onDelete: vi.fn(),
  onEdit: vi.fn(),
  onRemoveFromQueue: vi.fn(),
  onSetFavorite: vi.fn(),
  onToggleFavorite: vi.fn(),
};

function makeBook(overrides: Partial<LibraryBook> = {}): LibraryBook {
  return {
    authors: ["Михайло Коцюбинський"],
    href: "/books/book-1",
    id: "book-1",
    isFavorite: false,
    ownershipStatus: "owned",
    readingStatus: "not_started",
    status: statusEntry(readingStatuses, "not_started", "Не почато"),
    title: TITLE,
    ...overrides,
  };
}

describe("BookCardActions labels", () => {
  it("names the heart after the book and leaves it unpressed for a book outside favorites", () => {
    renderWithProviders(
      <BookCardActions actions={actions} book={makeBook()} onOpenDialog={vi.fn()} />,
    );

    expect(screen.getByRole("button", { name: HEART_NAME })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("keeps the same heart name and presses it for a favorite book", () => {
    renderWithProviders(
      <BookCardActions
        actions={actions}
        book={makeBook({ isFavorite: true })}
        onOpenDialog={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: HEART_NAME })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("offers deleting the book by name in the card menu", async () => {
    renderWithProviders(
      <BookCardActions actions={actions} book={makeBook()} onOpenDialog={vi.fn()} />,
    );

    await userEvent.click(screen.getByRole("button", { name: library.menu }));

    expect(
      await screen.findByRole("menuitem", { name: library.actions.delete }),
    ).toBeInTheDocument();
  });
});

describe("BookCardActions pending favorite", () => {
  it("keeps the heart focused and ignores a second Enter once its book is pending", async () => {
    const user = userEvent.setup();
    const onToggleFavorite = vi.fn();
    const book = makeBook();
    const view = renderWithProviders(
      <BookCardActions
        actions={{ ...actions, onToggleFavorite }}
        book={book}
        onOpenDialog={vi.fn()}
      />,
    );
    const heart = screen.getByRole("button", { name: HEART_NAME });

    await user.tab();
    await user.keyboard("{Enter}");
    view.rerender(
      <BookCardActions
        actions={{ ...actions, isBookPending: (bookId) => bookId === book.id, onToggleFavorite }}
        book={book}
        onOpenDialog={vi.fn()}
      />,
    );
    await user.keyboard("{Enter}");

    expect(onToggleFavorite).toHaveBeenCalledOnce();
    expect(heart).toHaveFocus();
    expect(heart).toBeEnabled();
    expect(heart).toHaveAttribute("aria-disabled", "true");
    expect(heart).toHaveAccessibleName(HEART_NAME);
    expect(heart).toHaveAttribute("aria-pressed", "false");
  });
});
