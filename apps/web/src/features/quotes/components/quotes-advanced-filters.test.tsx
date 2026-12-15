import "@testing-library/jest-dom/vitest";

import type { QuotesFacetsView } from "@app/shared";

import { defaultUserProfileSettings } from "@app/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { FacetOptionsStatus } from "@/components/facet-multiselect";

import messages from "@/messages/uk.json";
import {
  createTestQueryClient,
  renderWithProviders,
  screen,
  userEvent,
  within,
} from "@/test-utils";

import type { QuotesQueryState } from "../model/quotes-query";

import { quoteKeys } from "../api/quote-keys";
import { QuotesAdvancedFilters } from "./quotes-advanced-filters";

const COPY = {
  books: messages.quotes.advancedFilters.sections.books,
  filtersTitle: messages.common.filters.title,
  filtersTrigger: messages.common.filters.trigger,
  loading: messages.common.loading,
  unavailableBook: messages.common.filters.unavailable.book,
} as const;

const MISSING_BOOK = { id: "book-9", title: "Діти Дюни" } as const;

const FACETS: QuotesFacetsView = {
  authors: [{ count: 13, id: "author-1", name: "Френк Герберт" }],
  books: [
    { count: 8, id: "book-1", title: "Дюна" },
    { count: 5, id: "book-2", title: "Месія Дюни" },
  ],
  favoritesCount: 2,
  spoilerCount: 1,
  totalCount: 13,
  withCommentCount: 3,
  withoutCommentCount: 10,
  withoutSpoilerCount: 12,
};

const FACETS_OF_ANOTHER_SEARCH: QuotesFacetsView = {
  authors: [{ count: 3, id: "author-1", name: "Френк Герберт" }],
  books: [{ count: 3, id: MISSING_BOOK.id, title: MISSING_BOOK.title }],
  favoritesCount: 0,
  spoilerCount: 0,
  totalCount: 3,
  withCommentCount: 0,
  withoutCommentCount: 3,
  withoutSpoilerCount: 3,
};

const RENAMED_BOOK = { id: "book-7", newTitle: "Нова назва", oldTitle: "Стара назва" } as const;

const CURRENT_FACETS = {
  facets: FACETS,
  facetsCurrent: true,
  facetsStatus: "success",
} as const;

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

type CachedFacetsResponse = {
  facets: QuotesFacetsView;
  search: string;
  updatedAt: number;
};

type PanelSetup = {
  cachedFacets?: QuotesFacetsView;
  cachedResponses?: readonly CachedFacetsResponse[];
  facets: QuotesFacetsView | undefined;
  facetsCurrent: boolean;
  facetsStatus: FacetOptionsStatus;
  selectedBooks?: string[];
};

function bookChipTexts(panel: HTMLElement): string[] {
  return within(within(panel).getByRole("list", { name: COPY.books }))
    .getAllByRole("listitem")
    .map((chip) => chip.textContent ?? "");
}

function facetsListingRenamedBook(title: string): QuotesFacetsView {
  return { ...FACETS_OF_ANOTHER_SEARCH, books: [{ count: 3, id: RENAMED_BOOK.id, title }] };
}

async function openBookList(panel: HTMLElement): Promise<HTMLElement> {
  await userEvent.click(within(panel).getByRole("button", { name: new RegExp(`^${COPY.books}`) }));
  return screen.findByRole("listbox", { name: COPY.books });
}

async function openFilterPanel({
  cachedFacets,
  cachedResponses = [],
  facets,
  facetsCurrent,
  facetsStatus,
  selectedBooks = [],
}: PanelSetup): Promise<HTMLElement> {
  const queryClient = createTestQueryClient();
  queryClient.setQueryDefaults(quoteKeys.facetsRoot, { gcTime: Infinity });
  if (cachedFacets !== undefined) {
    queryClient.setQueryData(quoteKeys.facets({ q: "діти" }), cachedFacets);
  }
  for (const cached of cachedResponses) {
    queryClient.setQueryData(quoteKeys.facets({ q: cached.search }), cached.facets, {
      updatedAt: cached.updatedAt,
    });
  }

  renderWithProviders(
    <QuotesAdvancedFilters
      facets={facets}
      facetsCurrent={facetsCurrent}
      facetsStatus={facetsStatus}
      onApply={vi.fn()}
      onRetryFacets={vi.fn()}
      state={stateWith(selectedBooks)}
    />,
    { queryClient },
  );

  await userEvent.click(
    screen.getByRole("button", { name: new RegExp(`^${COPY.filtersTrigger}`) }),
  );
  return screen.findByRole("dialog", { name: COPY.filtersTitle });
}

function optionTexts(listbox: HTMLElement): string[] {
  return within(listbox)
    .getAllByRole("option")
    .map((option) => option.textContent ?? "");
}

function stateWith(book: string[]): QuotesQueryState {
  return {
    author: [],
    book,
    bookId: null,
    createdFrom: null,
    createdTo: null,
    filter: "all",
    q: "",
    sort: "newest",
    view: "grid",
  };
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation((input) => {
    const url = String(input);
    if (url.includes("/api/profile/settings")) {
      return Promise.resolve(
        new Response(JSON.stringify(defaultUserProfileSettings), {
          headers: { "Content-Type": "application/json" },
          status: 200,
        }),
      );
    }
    return Promise.reject(new Error(`unexpected ${url}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("QuotesAdvancedFilters book counts", () => {
  it("shows the server counts while the facets describe the applied filters", async () => {
    const panel = await openFilterPanel(CURRENT_FACETS);

    expect(optionTexts(await openBookList(panel))).toEqual(["Дюна8", "Месія Дюни5"]);
  });

  it("hides the counts while the facets still belong to a previous search", async () => {
    const panel = await openFilterPanel({ ...CURRENT_FACETS, facetsCurrent: false });

    expect(optionTexts(await openBookList(panel))).toEqual(["Дюна", "Месія Дюни"]);
  });

  it("hides the counts once the draft differs from the applied filters", async () => {
    const panel = await openFilterPanel(CURRENT_FACETS);
    const listbox = await openBookList(panel);

    await userEvent.click(within(listbox).getByRole("option", { name: /^Дюна/ }));

    expect(optionTexts(listbox)).toEqual(["Дюна", "Месія Дюни"]);
  });

  it("counts a selected book missing from the complete facets as zero", async () => {
    const panel = await openFilterPanel({
      ...CURRENT_FACETS,
      cachedFacets: FACETS_OF_ANOTHER_SEARCH,
      selectedBooks: [MISSING_BOOK.id],
    });

    expect(optionTexts(await openBookList(panel))).toEqual([
      `${MISSING_BOOK.title}0`,
      "Дюна8",
      "Месія Дюни5",
    ]);
  });

  it("shows no zero for a missing selected book while the facets belong to a previous search", async () => {
    const panel = await openFilterPanel({
      ...CURRENT_FACETS,
      cachedFacets: FACETS_OF_ANOTHER_SEARCH,
      facetsCurrent: false,
      selectedBooks: [MISSING_BOOK.id],
    });

    expect(optionTexts(await openBookList(panel))).toEqual([
      MISSING_BOOK.title,
      "Дюна",
      "Месія Дюни",
    ]);
  });
});

describe("QuotesAdvancedFilters selected book labels", () => {
  it("keeps the title of a selected book that only an earlier facets response listed", async () => {
    const panel = await openFilterPanel({
      ...CURRENT_FACETS,
      cachedFacets: FACETS_OF_ANOTHER_SEARCH,
      selectedBooks: [MISSING_BOOK.id],
    });

    expect(
      within(panel).getByRole("button", { name: `${COPY.books} ${MISSING_BOOK.title}` }),
    ).toBeInTheDocument();
    expect(bookChipTexts(panel)).toEqual([MISSING_BOOK.title]);
  });

  it("shows the newest title of a selected book that two cached facets responses name differently", async () => {
    const panel = await openFilterPanel({
      ...CURRENT_FACETS,
      cachedResponses: [
        {
          facets: facetsListingRenamedBook(RENAMED_BOOK.oldTitle),
          search: "відьмак",
          updatedAt: 1000,
        },
        {
          facets: facetsListingRenamedBook(RENAMED_BOOK.newTitle),
          search: "сапковський",
          updatedAt: 2000,
        },
      ],
      selectedBooks: [RENAMED_BOOK.id],
    });

    expect(
      within(panel).getByRole("button", { name: `${COPY.books} ${RENAMED_BOOK.newTitle}` }),
    ).toBeInTheDocument();
    expect(bookChipTexts(panel)).toEqual([RENAMED_BOOK.newTitle]);
  });

  it("marks a selected book no facets response ever listed as unavailable", async () => {
    const panel = await openFilterPanel({ ...CURRENT_FACETS, selectedBooks: [MISSING_BOOK.id] });

    expect(bookChipTexts(panel)).toEqual([COPY.unavailableBook]);
  });

  it("shows the loading label for a selected book while the facets are loading", async () => {
    const panel = await openFilterPanel({
      facets: undefined,
      facetsCurrent: false,
      facetsStatus: "pending",
      selectedBooks: [MISSING_BOOK.id],
    });

    expect(bookChipTexts(panel)).toEqual([COPY.loading]);
  });
});
