import "@testing-library/jest-dom/vitest";
import type { BookCharacterView, Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { afterEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { makeBookCharacterView, makeCharacterAppearanceBook } from "../model/characters.fixtures";
import { CharacterExploreCard } from "./character-explore-card";

const push = vi.fn<(href: string) => void>();

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
  useRouter: () => ({ push, replace: vi.fn() }),
}));

const explore = messages.characters.page.hub.explore;

const PERSON = /Навколо персонажа/u;
const TREE = /Родинне дерево/u;

function appearanceIn(id: string, title: string): BookCharacterView {
  return makeBookCharacterView({
    book: makeCharacterAppearanceBook({ id, title }),
    bookId: id,
    id: `appearance-${id}`,
  });
}

const firstBook = appearanceIn("book-1", "Останнє бажання");
const secondBook = appearanceIn("book-2", "Меч призначення");

function showCard(appearances: BookCharacterView[], selectedBookId: Nullable<string> = null) {
  const onOpenBooks = vi.fn();
  renderWithProviders(
    <CharacterExploreCard
      appearances={appearances}
      characterId="char-1"
      onOpenBooks={onOpenBooks}
      selectedBookId={selectedBookId}
    />,
  );
  return { onOpenBooks };
}

afterEach(() => {
  vi.clearAllMocks();
});

describe("CharacterExploreCard with one book", () => {
  it("links the map and the tree straight to that book", () => {
    showCard([firstBook]);

    expect(screen.getByRole("link", { name: PERSON })).toHaveAttribute(
      "href",
      expect.stringContaining("book-1"),
    );
    expect(screen.getByRole("link", { name: TREE })).toHaveAttribute(
      "href",
      expect.stringContaining("book-1"),
    );
  });

  it("asks for no book choice", () => {
    showCard([firstBook]);

    expect(screen.queryByRole("button", { name: PERSON })).not.toBeInTheDocument();
  });
});

describe("CharacterExploreCard with several books", () => {
  it("links straight to the book already selected", () => {
    showCard([firstBook, secondBook], "book-2");

    expect(screen.getByRole("link", { name: PERSON })).toHaveAttribute(
      "href",
      expect.stringContaining("book-2"),
    );
  });

  it("asks for the book in a dialog named after the chosen action", async () => {
    showCard([firstBook, secondBook]);

    await userEvent.click(screen.getByRole("button", { name: TREE }));

    const dialog = await screen.findByRole("dialog", { name: explore.picker.title.tree });
    expect(within(dialog).getAllByRole("radio")).toHaveLength(2);
    expect(within(dialog).getByRole("radio", { name: "Останнє бажання" })).toBeInTheDocument();
    expect(within(dialog).getByRole("radio", { name: "Меч призначення" })).toBeInTheDocument();
  });

  it("keeps opening disabled until a book is chosen", async () => {
    showCard([firstBook, secondBook]);

    await userEvent.click(screen.getByRole("button", { name: PERSON }));

    const dialog = await screen.findByRole("dialog", { name: explore.picker.title.person });
    expect(within(dialog).getByRole("button", { name: explore.picker.submit })).toBeDisabled();
  });

  it("opens the action for the chosen book", async () => {
    showCard([firstBook, secondBook]);
    await userEvent.click(screen.getByRole("button", { name: PERSON }));
    const dialog = await screen.findByRole("dialog", { name: explore.picker.title.person });

    await userEvent.click(within(dialog).getByRole("radio", { name: "Меч призначення" }));
    await userEvent.click(within(dialog).getByRole("button", { name: explore.picker.submit }));

    expect(push).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("book-2"));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("returns focus to the action after the dialog is cancelled", async () => {
    showCard([firstBook, secondBook]);
    const action = screen.getByRole("button", { name: TREE });
    await userEvent.click(action);
    const dialog = await screen.findByRole("dialog", { name: explore.picker.title.tree });

    await userEvent.click(within(dialog).getByRole("button", { name: explore.picker.cancel }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(action).toHaveFocus();
    expect(push).not.toHaveBeenCalled();
  });
});

describe("CharacterExploreCard without books", () => {
  it("explains that the map and the tree need a book", () => {
    showCard([]);

    expect(screen.getByText(explore.unlinked)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: PERSON })).not.toBeInTheDocument();
  });

  it("opens the books tab from the explanation", async () => {
    const { onOpenBooks } = showCard([]);

    await userEvent.click(screen.getByRole("button", { name: explore.unlinkedAction }));

    expect(onOpenBooks).toHaveBeenCalledTimes(1);
  });
});
