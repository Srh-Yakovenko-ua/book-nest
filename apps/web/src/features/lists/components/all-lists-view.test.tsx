import "@testing-library/jest-dom/vitest";

import type { CustomListCard } from "@app/shared";
import type { ReactNode } from "react";

import { describe, expect, it, vi } from "vitest";

import type { ContentActivity, ContentBase, ResolvedContentState } from "@/lib/content-state";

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
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const emptyTitle = messages.lists.catalog.empty.title;
const catalog = messages.lists.catalog;
const contentState = messages.common.contentState;
const clearSearch = messages.common.collection.search.clear;

const IDLE_ACTIVITY: ContentActivity = {
  allShown: false,
  canLoadMore: false,
  pagination: "none",
  paused: false,
  refetchFailed: false,
  update: "idle",
};

type ViewProps = Parameters<typeof AllListsView>[0];

function listStateOf(
  base: ContentBase,
  activity: Partial<ContentActivity> = {},
): ResolvedContentState {
  return { activity: { ...IDLE_ACTIVITY, ...activity }, base };
}

function renderView(overrides: Partial<ViewProps> = {}) {
  const props: ViewProps = {
    allShownLabel: "Усі списки показано",
    lists: [makeCustomListCard()],
    listState: listStateOf({ kind: "ready" }),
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
    showMetrics: true,
    showTools: true,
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

  it("shows a busy grid skeleton while lists are loading in the grid view", () => {
    renderView({
      lists: [],
      listState: listStateOf({ kind: "loading", paused: false, reason: "initial" }),
    });

    expect(document.querySelector("[aria-busy]")).toHaveClass("grid");
    expect(screen.queryByText(emptyTitle)).not.toBeInTheDocument();
  });

  it("shows a row skeleton while lists are loading in the list view", () => {
    renderView({
      lists: [],
      listState: listStateOf({ kind: "loading", paused: false, reason: "initial" }),
      view: "list",
    });

    expect(document.querySelector("[aria-busy]")).toHaveClass("flex-col");
    expect(document.querySelector("[aria-busy]")).not.toHaveClass("grid");
  });

  it("shows the skeleton instead of a blank area while new criteria have no rows yet", () => {
    renderView({
      lists: [],
      listState: listStateOf({ kind: "loading", paused: false, reason: "criteria" }),
    });

    expect(document.querySelector("[aria-busy]")).toBeInTheDocument();
    expect(screen.queryByText(catalog.noResults.title)).not.toBeInTheDocument();
  });

  it("shows an error alert with a retry action", async () => {
    const onRetry = vi.fn();
    renderView({ lists: [], listState: listStateOf({ kind: "error" }), onRetry });

    const alert = screen.getByRole("alert");
    expect(within(alert).getByText(catalog.error.title)).toBeInTheDocument();

    await userEvent.click(within(alert).getByRole("button", { name: "Спробувати ще раз" }));

    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("offers create and library actions when there are no lists at all", async () => {
    const onOpenLibrary = vi.fn();
    renderView({
      lists: [],
      listState: listStateOf({ kind: "empty", reason: "initial" }),
      onOpenLibrary,
    });

    expect(screen.getByText(emptyTitle)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Створити список" })).toHaveLength(1);

    await userEvent.click(screen.getByRole("button", { name: "Перейти до всіх книг" }));

    expect(onOpenLibrary).toHaveBeenCalledOnce();
  });

  it("drops the library action when there is no library to open", () => {
    renderView({
      lists: [],
      listState: listStateOf({ kind: "empty", reason: "initial" }),
      onOpenLibrary: null,
    });

    expect(screen.getByText(emptyTitle)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Перейти до всіх книг" })).not.toBeInTheDocument();
  });

  it("offers to clear every criterion when the search and filters match nothing", async () => {
    const onClearAll = vi.fn();
    const onClearSearch = vi.fn();
    renderView({
      lists: [],
      listState: listStateOf({ kind: "empty", reason: "combined" }),
      onClearAll,
      onClearSearch,
    });

    expect(screen.getByText(catalog.noResults.title)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: clearSearch })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: contentState.clearAllCriteria }));

    expect(onClearAll).toHaveBeenCalledOnce();
    expect(onClearSearch).not.toHaveBeenCalled();
  });

  it("offers to reset the filters when the filters alone match nothing", async () => {
    const onClearAll = vi.fn();
    renderView({
      lists: [],
      listState: listStateOf({ kind: "empty", reason: "filters" }),
      onClearAll,
    });

    expect(screen.getByText(contentState.filters.title)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: contentState.resetFilters }));

    expect(onClearAll).toHaveBeenCalledOnce();
  });

  it("offers to clear only the search when the search alone matches nothing", async () => {
    const onClearAll = vi.fn();
    const onClearSearch = vi.fn();
    renderView({
      lists: [],
      listState: listStateOf({ kind: "empty", reason: "search" }),
      onClearAll,
      onClearSearch,
    });

    expect(screen.getByText(contentState.search.title)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: contentState.clearAllCriteria }),
    ).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: clearSearch }));

    expect(onClearSearch).toHaveBeenCalledOnce();
    expect(onClearAll).not.toHaveBeenCalled();
  });

  it("loads the next page once the sentinel reaches the viewport", () => {
    const onLoadMore = vi.fn();
    renderView({
      listState: listStateOf({ kind: "ready" }, { canLoadMore: true, pagination: "idle" }),
      onLoadMore,
    });

    viewport.enterViewport();

    expect(onLoadMore).toHaveBeenCalledOnce();
  });

  it("does not auto-load while the current list cannot load more", () => {
    const onLoadMore = vi.fn();
    renderView({
      listState: listStateOf({ kind: "ready" }, { canLoadMore: false, pagination: "idle" }),
      onLoadMore,
    });

    viewport.enterViewport();

    expect(onLoadMore).not.toHaveBeenCalled();
  });

  it("stops auto-loading and offers a retry when the next page fails", async () => {
    const onLoadMore = vi.fn();
    renderView({
      listState: listStateOf({ kind: "ready" }, { canLoadMore: true, pagination: "error" }),
      onLoadMore,
    });

    viewport.enterViewport();
    expect(onLoadMore).not.toHaveBeenCalled();

    const alert = screen.getByRole("alert");
    expect(within(alert).getByText("Не вдалося завантажити ще списки")).toBeInTheDocument();

    await userEvent.click(within(alert).getByRole("button"));

    expect(onLoadMore).toHaveBeenCalledOnce();
  });

  it("reports that every list is shown once the last of several pages is loaded", () => {
    renderView({ listState: listStateOf({ kind: "ready" }, { allShown: true }) });

    expect(screen.getByText("Усі списки показано")).toBeInTheDocument();
  });

  it("stays quiet about the end of a list that fits on one page", () => {
    renderView({ listState: listStateOf({ kind: "ready" }, { allShown: false }) });

    expect(screen.queryByText("Усі списки показано")).not.toBeInTheDocument();
  });

  it("dims the current lists only while new criteria are loading", () => {
    const { unmount } = renderView({
      listState: listStateOf({ kind: "ready" }, { update: "refreshing" }),
    });
    expect(document.querySelector('[aria-busy="true"]')).not.toBeInTheDocument();
    unmount();

    renderView({ listState: listStateOf({ kind: "ready" }, { update: "updating-criteria" }) });
    expect(document.querySelector('[aria-busy="true"]')).toBeInTheDocument();
  });

  it("keeps the summary next to the error when the metrics are still shown", () => {
    renderView({ lists: [], listState: listStateOf({ kind: "error" }) });

    expect(screen.getByText("SUMMARY")).toBeInTheDocument();
  });

  it("hides the summary, sidebar and toolbar when the chrome is off", () => {
    renderView({
      lists: [],
      listState: listStateOf({ kind: "empty", reason: "initial" }),
      showMetrics: false,
      showTools: false,
    });

    expect(screen.queryByText("SUMMARY")).not.toBeInTheDocument();
    expect(screen.queryByText("SIDEBAR")).not.toBeInTheDocument();
    expect(screen.queryByText("TOOLBAR")).not.toBeInTheDocument();
  });
});
