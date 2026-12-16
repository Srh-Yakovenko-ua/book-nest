import "@testing-library/jest-dom/vitest";
import { renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";

import type { LibraryQueryState, LibraryScope } from "./library-query";

import { countLibraryAdvancedFilters } from "./library-advanced-filter-values";
import { useLibraryFilterChips } from "./use-library-filter-chips";

const VAMPIRES_TAG_ID = "0b6f7b1e-4a5f-4a2b-9a51-1c1f0b8a9e01";

const activeFilters = messages.books.library.activeFilters;
const formatOptions = messages.books.format.options;
const ownerOptions = messages.books.ownershipStatus.options;
const readingStatus = messages.books.readingStatus.options;

function makeState(overrides: Partial<LibraryQueryState> = {}): LibraryQueryState {
  return {
    ageCategory: [],
    author: [],
    bookType: null,
    format: [],
    genre: [],
    hasCover: null,
    hasRating: null,
    isFavorite: null,
    language: [],
    owner: [],
    pagesMax: null,
    pagesMin: null,
    publisher: [],
    publisherPresence: "all",
    q: "",
    ratingMax: null,
    ratingMin: null,
    sort: "created_desc",
    status: [],
    tag: [],
    view: "grid",
    yearMax: null,
    yearMin: null,
    ...overrides,
  };
}

function renderChips(state: LibraryQueryState, scope: LibraryScope = "all") {
  const setState = vi.fn();
  const { result } = renderHook(
    () =>
      useLibraryFilterChips({
        labelSources: {
          authorName: () => undefined,
          genreName: (key) => key,
          pending: { authors: false, genres: false, tags: false },
          resolveEntityName: () => undefined,
          resolveTag: (id) =>
            id === VAMPIRES_TAG_ID ? { color: "lavender", id, name: "вампіри" } : undefined,
        },
        scope,
        setState,
        state,
      }),
    { wrapper },
  );
  return { chips: result.current, setState };
}

function wrapper({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider locale="uk" messages={messages}>
      {children}
    </NextIntlClientProvider>
  );
}

describe("useLibraryFilterChips publisherPresence", () => {
  it.each([
    ["missing", "Без видавництва"],
    ["assigned", "З видавництвом"],
  ] as const)("labels %s as %s", (publisherPresence, label) => {
    const { chips } = renderChips(makeState({ publisherPresence }));
    expect(chips.map((chip) => chip.label)).toEqual([label]);
  });

  it("removes only publisherPresence", () => {
    const { chips, setState } = renderChips(
      makeState({ publisherPresence: "missing", q: "Кобзар", status: ["reading"] }),
    );

    chips.find((chip) => chip.label === "Без видавництва")?.onRemove();

    expect(setState).toHaveBeenCalledWith({ publisherPresence: null });
  });

  it("keeps q and publisherPresence out of the Advanced badge count", () => {
    const state = makeState({ publisherPresence: "missing", q: "Кобзар", status: ["reading"] });
    const { chips } = renderChips(state);

    expect(chips.map((chip) => chip.label)).toEqual([
      readingStatus.reading,
      activeFilters.publisherPresence.missing,
    ]);
    expect(countLibraryAdvancedFilters(state, "all")).toBe(1);
  });
});

describe("useLibraryFilterChips quick presets", () => {
  it("leaves a search query out of the chips", () => {
    const { chips } = renderChips(makeState({ q: "Кобзар" }));

    expect(chips).toEqual([]);
  });

  it("does not chip the status a quick preset already represents", () => {
    const { chips } = renderChips(makeState({ format: ["paper"], status: ["finished"] }));

    expect(chips.map((chip) => chip.label)).toEqual([formatOptions.paper]);
  });

  it("chips the borrowed owner pair on favorites, where no quick preset represents it", () => {
    const { chips } = renderChips(
      makeState({ owner: ["borrowed_from_someone", "lent_to_someone"] }),
      "favorites",
    );

    expect(chips.map((chip) => chip.label)).toEqual([
      ownerOptions.borrowed_from_someone,
      ownerOptions.lent_to_someone,
    ]);
  });

  it("does not chip the borrowed owner pair on all books, where its preset represents it", () => {
    const { chips } = renderChips(
      makeState({ owner: ["borrowed_from_someone", "lent_to_someone"] }),
      "all",
    );

    expect(chips).toEqual([]);
  });

  it("chips a status combination no quick preset matches", () => {
    const { chips } = renderChips(makeState({ status: ["finished", "reading"] }));

    expect(chips.map((chip) => chip.label)).toEqual([
      readingStatus.finished,
      readingStatus.reading,
    ]);
  });
});

describe("useLibraryFilterChips tags", () => {
  it("names a tag chip and paints it in the tag color", () => {
    const { chips } = renderChips(makeState({ tag: [VAMPIRES_TAG_ID] }));

    expect(chips).toEqual([expect.objectContaining({ label: "вампіри", tagColor: "lavender" })]);
  });

  it("paints a tag it cannot resolve as parchment", () => {
    const { chips } = renderChips(makeState({ tag: ["missing-tag"] }));

    expect(chips).toEqual([expect.objectContaining({ tagColor: "parchment" })]);
  });
});
