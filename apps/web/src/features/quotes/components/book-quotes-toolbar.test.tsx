import "@testing-library/jest-dom/vitest";

import type { QuotesFacetsView } from "@app/shared";
import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { BookQuotesTabState } from "../model/book-quotes-tab-query";
import type { QuotesResults } from "./quotes-toolbar";

import { BookQuotesToolbar } from "./book-quotes-toolbar";

const FACETS: QuotesFacetsView = {
  authors: [{ count: 9, id: "author-1", name: "Френк Герберт" }],
  books: [{ count: 9, id: "book-1", title: "Дюна" }],
  favoritesCount: 3,
  spoilerCount: 2,
  totalCount: 9,
  withCommentCount: 4,
  withoutCommentCount: 5,
  withoutSpoilerCount: 7,
};

const DEFAULT_STATE: BookQuotesTabState = { quoteFilter: "all", quoteQ: "", quoteSort: "page" };

const COPY = {
  clearAll: messages.common.filters.clearAll,
  quickFilters: messages.quotes.toolbar.filterLabel,
  search: messages.quotes.bookTab.searchLabel,
  sort: messages.common.collection.sort.label,
  sortSheet: messages.common.collection.sort.sheetTitle,
  view: messages.common.collection.view.label,
} as const;

const MOBILE_SORT_TRIGGER = new RegExp(`^${COPY.sort}: `);

const translateResults = createTranslator({ locale: "uk", messages, namespace: "quotes.results" });

const READY_RESULTS: QuotesResults = {
  counts: { baseTotal: 9, filteredTotal: 9, loadedCount: 9 },
  status: "ready",
};

type ToolbarOptions = Partial<
  Pick<ComponentProps<typeof BookQuotesToolbar>, "facets" | "facetsPending" | "results">
> & { hasActiveFilters?: boolean; hasActiveSearch?: boolean; state?: BookQuotesTabState };

function quickFilters() {
  return within(screen.getByRole("radiogroup", { name: COPY.quickFilters }));
}

function renderToolbar({
  hasActiveFilters = false,
  hasActiveSearch = false,
  state = DEFAULT_STATE,
  ...props
}: ToolbarOptions = {}) {
  const query = {
    clearSearch: vi.fn(),
    hasActiveFilters,
    hasActiveSearch,
    setFilter: vi.fn(),
    setSearch: vi.fn(),
    setSort: vi.fn(),
    state,
  };
  const onClearAll = vi.fn();
  renderWithProviders(
    <BookQuotesToolbar
      facets={FACETS}
      facetsPending={false}
      onClearAll={onClearAll}
      query={query}
      results={READY_RESULTS}
      searchInputRef={createRef<HTMLInputElement>()}
      searchResetKey={0}
      {...props}
    />,
  );
  return { onClearAll, query };
}

describe("BookQuotesToolbar", () => {
  it("keeps the toolbar compact, without the archive-only controls", () => {
    renderToolbar();

    expect(screen.getByRole("textbox", { name: COPY.search })).toBeVisible();
    expect(screen.getByRole("textbox", { name: COPY.search })).toHaveAttribute(
      "placeholder",
      "Пошук за текстом, коментарем, розділом або сторінкою…",
    );
    expect(screen.queryByRole("radiogroup", { name: COPY.view })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Фільтри/ })).not.toBeInTheDocument();
    expect(screen.queryByText("Книга")).not.toBeInTheDocument();
    expect(screen.queryByText("Френк Герберт")).not.toBeInTheDocument();
  });

  it("leaves the add action to the section header", () => {
    renderToolbar();

    expect(
      screen.queryByRole("button", { name: messages.quotes.actions.add }),
    ).not.toBeInTheDocument();
  });

  it("shows the five quick filters with the counts from the facets", async () => {
    const { query } = renderToolbar();

    expect(quickFilters().getAllByRole("radio")).toHaveLength(5);
    expect(quickFilters().getByRole("radio", { name: "Усі 9" })).toBeChecked();
    expect(quickFilters().getByRole("radio", { name: "Улюблені 3" })).toBeInTheDocument();
    expect(quickFilters().getByRole("radio", { name: "З коментарем 4" })).toBeInTheDocument();
    expect(quickFilters().getByRole("radio", { name: "Без спойлерів 7" })).toBeInTheDocument();
    expect(quickFilters().getByRole("radio", { name: "Зі спойлерами 2" })).toBeInTheDocument();

    await userEvent.click(quickFilters().getByRole("radio", { name: "З коментарем 4" }));

    expect(query.setFilter).toHaveBeenCalledWith("with_comment");
  });

  it("marks the chip counts as pending while the facets load", () => {
    renderToolbar({ facets: undefined, facetsPending: true });

    const chips = quickFilters().getAllByRole("radio");
    expect(chips).toHaveLength(5);
    for (const chip of chips) {
      expect(chip.querySelector("[data-slot='chip-count-pending']")).toBeInTheDocument();
    }
  });

  it("offers exactly the page, newest and oldest sorts", async () => {
    const { query } = renderToolbar();

    await userEvent.click(screen.getByRole("combobox", { name: COPY.sort }));
    const options = await screen.findAllByRole("option");

    expect(options.map((option) => option.textContent)).toEqual([
      "За сторінкою: від меншої",
      "За датою додавання: спочатку нові",
      "За датою додавання: спочатку старі",
    ]);
    await userEvent.click(
      screen.getByRole("option", { name: "За датою додавання: спочатку нові" }),
    );

    expect(query.setSort).toHaveBeenCalledWith("newest");
  });

  it("offers the same three sorts in the mobile sheet", async () => {
    const { query } = renderToolbar();

    const trigger = screen.getByRole("button", { name: MOBILE_SORT_TRIGGER });
    expect(trigger).toHaveAccessibleName(
      `${COPY.sort}: ${messages.quotes.sort.mobile.trigger.page}`,
    );
    await userEvent.click(trigger);
    const sheet = await screen.findByRole("dialog", { name: COPY.sortSheet });
    const radios = within(sheet).getAllByRole("radio");

    expect(radios).toHaveLength(3);
    expect(within(sheet).queryByText("Назва: А–Я")).not.toBeInTheDocument();
    expect(within(sheet).queryByText("Автор: А–Я")).not.toBeInTheDocument();

    await userEvent.click(within(sheet).getByRole("radio", { name: "Спочатку старі" }));

    await waitFor(() => expect(query.setSort).toHaveBeenCalledWith("oldest"));
  });

  it("commits a one-character search", async () => {
    const { query } = renderToolbar();

    await userEvent.type(screen.getByRole("textbox", { name: COPY.search }), "7");

    await waitFor(() => expect(query.setSearch).toHaveBeenCalledWith("7"));
  });

  it("clears the search without touching the filter or the sort", async () => {
    const { onClearAll, query } = renderToolbar({
      hasActiveFilters: true,
      hasActiveSearch: true,
      state: { quoteFilter: "favorites", quoteQ: "страх", quoteSort: "newest" },
    });

    await userEvent.click(screen.getByRole("button", { name: "Очистити пошук" }));

    expect(query.clearSearch).toHaveBeenCalledOnce();
    expect(query.setSearch).not.toHaveBeenCalled();
    expect(query.setFilter).not.toHaveBeenCalled();
    expect(query.setSort).not.toHaveBeenCalled();
    expect(onClearAll).not.toHaveBeenCalled();
  });

  it("offers to clear everything next to the results when a search meets a quick filter", async () => {
    const { onClearAll, query } = renderToolbar({
      hasActiveFilters: true,
      hasActiveSearch: true,
      results: { counts: { filteredTotal: 2, loadedCount: 2 }, status: "ready" },
      state: { quoteFilter: "favorites", quoteQ: "страх", quoteSort: "newest" },
    });

    await userEvent.click(screen.getByRole("button", { name: COPY.clearAll }));

    expect(onClearAll).toHaveBeenCalledOnce();
    expect(query.setSort).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox", { name: COPY.search })).toHaveFocus();
  });

  it("keeps the clear-everything action away while only the search is active", () => {
    renderToolbar({
      hasActiveSearch: true,
      state: { quoteFilter: "all", quoteQ: "страх", quoteSort: "page" },
    });

    expect(screen.queryByRole("button", { name: COPY.clearAll })).not.toBeInTheDocument();
  });

  it("counts the results it is given against the found total while criteria are active", () => {
    renderToolbar({
      hasActiveFilters: true,
      results: { counts: { baseTotal: 9, filteredTotal: 4, loadedCount: 3 }, status: "ready" },
      state: { quoteFilter: "with_comment", quoteQ: "", quoteSort: "page" },
    });

    expect(screen.getByRole("status")).toHaveTextContent(
      translateResults("foundPartial", { loaded: 3, total: 4 }),
    );
  });
});
