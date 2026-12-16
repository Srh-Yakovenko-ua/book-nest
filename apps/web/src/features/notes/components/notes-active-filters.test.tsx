import "@testing-library/jest-dom/vitest";

import type { ReactNode } from "react";

import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import type { FacetOption, FacetOptionsStatus } from "@/components/facet-multiselect";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, within } from "@/test-utils";

import type { NotesArchiveFacets } from "../api/use-notes-facets";
import type { NotesFacetDimension } from "../model/notes-archive-config";

import { NotesActiveFilters } from "./notes-active-filters";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const COPY = {
  activeFilters: messages.common.filters.activeLabel,
  loading: messages.common.loading,
  unavailableBook: messages.common.filters.unavailable.book,
} as const;

const translateChip = createTranslator({
  locale: "uk",
  messages,
  namespace: "notes.archive.activeFilters",
});

const NO_OPTIONS: Record<NotesFacetDimension, FacetOption[]> = {
  author: [],
  book: [],
  character: [],
  genre: [],
  series: [],
};

type ChipsSetup = {
  currentBooks: FacetOption[] | undefined;
  facetsStatus: FacetOptionsStatus;
  selectedBook: string;
  stableBooks: FacetOption[];
};

function facetsWithBooks(book: FacetOption[]): NotesArchiveFacets {
  return {
    categories: [],
    customCategories: [],
    options: { ...NO_OPTIONS, book },
    quickCounts: { all: 4, favorite: 1, no_spoiler: 3, pinned: 0, with_spoiler: 1 },
  };
}

function showChips({ currentBooks, facetsStatus, selectedBook, stableBooks }: ChipsSetup) {
  renderWithProviders(
    <NotesActiveFilters
      dimensions={["book"]}
      entries={[
        { dimension: "book", key: `book:${selectedBook}`, kind: "value", value: selectedBook },
      ]}
      facets={currentBooks === undefined ? undefined : facetsWithBooks(currentBooks)}
      facetsStatus={facetsStatus}
      onClearAll={vi.fn()}
      onRemove={vi.fn()}
      stableOptions={{ ...NO_OPTIONS, book: stableBooks }}
    />,
  );
  return screen.getByRole("group", { name: COPY.activeFilters });
}

describe("NotesActiveFilters book chip", () => {
  it("names a selected book missing from the current facets by its remembered title", () => {
    const chips = showChips({
      currentBooks: [{ label: "Дюна", value: "book-1" }],
      facetsStatus: "success",
      selectedBook: "book-9",
      stableBooks: [{ label: "Діти Дюни", value: "book-9" }],
    });

    expect(
      within(chips).getByText(translateChip("book", { name: "Діти Дюни" })),
    ).toBeInTheDocument();
  });

  it("prefers the title from the current facets over the remembered one", () => {
    const chips = showChips({
      currentBooks: [{ label: "Дюна", value: "book-1" }],
      facetsStatus: "success",
      selectedBook: "book-1",
      stableBooks: [{ label: "Дюна. Перше видання", value: "book-1" }],
    });

    expect(within(chips).getByText(translateChip("book", { name: "Дюна" }))).toBeInTheDocument();
    expect(
      within(chips).queryByText(translateChip("book", { name: "Дюна. Перше видання" })),
    ).not.toBeInTheDocument();
  });

  it("marks a selected book neither the current nor an earlier facets response listed as unavailable", () => {
    const chips = showChips({
      currentBooks: [{ label: "Дюна", value: "book-1" }],
      facetsStatus: "success",
      selectedBook: "book-9",
      stableBooks: [{ label: "Месія Дюни", value: "book-2" }],
    });

    expect(
      within(chips).getByText(translateChip("book", { name: COPY.unavailableBook })),
    ).toBeInTheDocument();
  });

  it("shows the loading label for an unknown selected book while the facets are loading", () => {
    const chips = showChips({
      currentBooks: undefined,
      facetsStatus: "pending",
      selectedBook: "book-9",
      stableBooks: [],
    });

    expect(
      within(chips).getByText(translateChip("book", { name: COPY.loading })),
    ).toBeInTheDocument();
  });
});
