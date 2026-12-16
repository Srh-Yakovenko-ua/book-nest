import "@testing-library/jest-dom/vitest";

import type { CustomListCard } from "@app/shared";
import type { ReactNode } from "react";

import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import {
  mockIntersectionObserver,
  renderWithProviders,
  screen,
  userEvent,
  within,
} from "@/test-utils";

import { makeCustomListCard } from "../model/lists.fixtures";
import { AllListsView } from "./all-lists-view";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

const emptyTitle = messages.lists.catalog.empty.title;
const catalog = messages.lists.catalog;
const { clearAll } = messages.common.filters;
const clearSearch = messages.common.collection.search.clear;

type ViewProps = Parameters<typeof AllListsView>[0];

function renderView(overrides: Partial<ViewProps> = {}) {
  const props: ViewProps = {
    allShownLabel: "Усі списки показано",
    hasActiveFilters: false,
    hasActiveSearch: false,
    hasAnyLists: true,
    hasNextPage: false,
    isError: false,
    isFetchingNextPage: false,
    isLoadMoreError: false,
    isPending: false,
    isRefreshing: false,
    lists: [makeCustomListCard()],
    loadMoreErrorLabel: "Не вдалося завантажити ще списки",
    onClearAll: vi.fn(),
    onClearSearch: vi.fn(),
    onCreateList: vi.fn(),
    onDeleteList: vi.fn(),
    onEditList: vi.fn(),
    onLoadMore: vi.fn(),
    onOpenLibrary: vi.fn(),
    onRetry: vi.fn(),
    refetchError: null,
    sidebar: <div>SIDEBAR</div>,
    summary: <div>SUMMARY</div>,
    toolbar: <div>TOOLBAR</div>,
    view: "grid",
    ...overrides,
  };
  return renderWithProviders(<AllListsView {...props} />);
}

describe("AllListsView", () => {
  const viewport = mockIntersectionObserver();

  it("renders the lists as cards in the given order", () => {
    const lists: CustomListCard[] = [
      makeCustomListCard({ id: "a", name: "Альфа" }),
      makeCustomListCard({ id: "b", name: "Бета" }),
    ];
    renderView({ lists });

    const links = screen.getAllByRole("link", { name: /Альфа|Бета/ });
    expect(links.map((link) => link.textContent)).toEqual(["Альфа", "Бета"]);
  });

  it("shows the toolbar and sidebar once lists are loaded", () => {
    renderView();

    expect(screen.getByText("TOOLBAR")).toBeInTheDocument();
    expect(screen.getByText("SIDEBAR")).toBeInTheDocument();
  });

  it("triggers list creation from the header action", async () => {
    const onCreateList = vi.fn();
    renderView({ onCreateList });

    await userEvent.click(screen.getByRole("button", { name: "Створити список" }));

    expect(onCreateList).toHaveBeenCalledOnce();
  });

  it("shows a busy skeleton while lists are loading", () => {
    renderView({ isPending: true, lists: [] });

    expect(document.querySelector("[aria-busy]")).toBeInTheDocument();
    expect(screen.queryByText(emptyTitle)).not.toBeInTheDocument();
  });

  it("shows an error alert with a retry action and keeps the toolbar", async () => {
    const onRetry = vi.fn();
    renderView({ isError: true, lists: [], onRetry });

    const alert = screen.getByRole("alert");
    expect(within(alert).getByText(catalog.error.title)).toBeInTheDocument();
    expect(screen.getByText("TOOLBAR")).toBeInTheDocument();

    await userEvent.click(within(alert).getByRole("button", { name: "Спробувати ще раз" }));

    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("offers create and library actions when there are no lists at all", async () => {
    const onOpenLibrary = vi.fn();
    renderView({ hasAnyLists: false, lists: [], onOpenLibrary });

    expect(screen.getByText(emptyTitle)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Створити список" })).toHaveLength(1);

    await userEvent.click(screen.getByRole("button", { name: "Перейти до всіх книг" }));

    expect(onOpenLibrary).toHaveBeenCalledOnce();
  });

  it("drops the library action when there is no library to open", () => {
    renderView({ hasAnyLists: false, lists: [], onOpenLibrary: null });

    expect(screen.getByText(emptyTitle)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Перейти до всіх книг" })).not.toBeInTheDocument();
  });

  it("offers to clear everything when a filter matches nothing", async () => {
    const onClearAll = vi.fn();
    const onClearSearch = vi.fn();
    renderView({
      hasActiveFilters: true,
      hasActiveSearch: true,
      hasAnyLists: true,
      lists: [],
      onClearAll,
      onClearSearch,
    });

    expect(screen.getByText(catalog.noResults.title)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: clearAll }));

    expect(onClearAll).toHaveBeenCalledOnce();
    expect(onClearSearch).not.toHaveBeenCalled();
  });

  it("offers to clear only the search when the search alone matches nothing", async () => {
    const onClearAll = vi.fn();
    const onClearSearch = vi.fn();
    renderView({ hasActiveSearch: true, hasAnyLists: true, lists: [], onClearAll, onClearSearch });

    expect(screen.queryByRole("button", { name: clearAll })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: clearSearch }));

    expect(onClearSearch).toHaveBeenCalledOnce();
    expect(onClearAll).not.toHaveBeenCalled();
  });

  it("loads the next page once the sentinel reaches the viewport", () => {
    const onLoadMore = vi.fn();
    renderView({ hasNextPage: true, onLoadMore });

    viewport.enterViewport();

    expect(onLoadMore).toHaveBeenCalledOnce();
  });

  it("stops auto-loading and offers a retry when the next page fails", async () => {
    const onLoadMore = vi.fn();
    renderView({ hasNextPage: true, isLoadMoreError: true, onLoadMore });

    viewport.enterViewport();
    expect(onLoadMore).not.toHaveBeenCalled();

    const alert = screen.getByRole("alert");
    expect(within(alert).getByText("Не вдалося завантажити ще списки")).toBeInTheDocument();

    await userEvent.click(within(alert).getByRole("button"));

    expect(onLoadMore).toHaveBeenCalledOnce();
  });

  it("reports that every list is shown once the last page is loaded", () => {
    renderView({ hasNextPage: false });

    expect(screen.getByText("Усі списки показано")).toBeInTheDocument();
  });

  it("shows the summary cards once lists are loaded and keeps them on error", () => {
    const { unmount } = renderView();
    expect(screen.getByText("SUMMARY")).toBeInTheDocument();
    unmount();

    renderView({ isError: true, lists: [] });
    expect(screen.getByText("SUMMARY")).toBeInTheDocument();
  });

  it("hides the summary and the toolbar when there are no lists at all", () => {
    renderView({ hasAnyLists: false, lists: [] });

    expect(screen.queryByText("SUMMARY")).not.toBeInTheDocument();
    expect(screen.queryByText("TOOLBAR")).not.toBeInTheDocument();
  });
});
