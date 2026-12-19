import type { Meta, StoryObj } from "@storybook/nextjs-vite";

import { expect, fn, userEvent, waitFor, within } from "storybook/test";

import type { SummaryCard } from "@/components/catalog/summary-cards";
import type { ContentActivity, ContentBase, ResolvedContentState } from "@/lib/content-state";

import { ownershipStatuses, readingStatuses } from "@/lib/book-status";
import { statusEntry } from "@/lib/book-status.fixtures";
import messages from "@/messages/uk.json";

import type { LibraryActions } from "../model/book-card-actions";
import type { LibraryBook } from "../model/library-book";

import { BooksLibraryView } from "./books-library-view";
import { LibrarySummarySidebar } from "./library-summary-sidebar";

const reading = statusEntry(readingStatuses, "reading", "Читаю");
const owned = statusEntry(ownershipStatuses, "owned", "У наявності");
const finished = statusEntry(readingStatuses, "finished", "Прочитано");
const wantToRead = statusEntry(readingStatuses, "want_to_read", "Хочу прочитати");

const books: LibraryBook[] = [
  {
    authors: ["Сара Дж. Маас"],
    formats: [
      { icon: "book", label: "Паперова", value: "paper" },
      { icon: "headphones", label: "Аудіокнига", value: "audiobook" },
    ],
    genres: [{ label: "Фентезі" }, { label: "Темне фентезі" }, { label: "Романтика" }],
    href: "/books/1/edit",
    id: "1",
    isFavorite: true,
    isInReadingQueue: false,
    ownership: { ...owned, label: "Маю" },
    ownershipStatus: "owned",
    pagesText: "768 стор.",
    progress: {
      ariaLabel: "Прогрес читання: 312 з 768",
      current: 312,
      total: 768,
      unit: "стор.",
    },
    publisher: "КСД",
    rating: 8,
    ratingLabel: "Рейтинг 8 з 10",
    readingStatus: "reading",
    series: {
      href: "/series/s1",
      id: "s1",
      name: "Двір шипів і троянд",
      position: 2,
      positionLabel: "2 з 3",
      total: 3,
    },
    status: reading,
    tags: [
      { color: "sage", id: "tag-1", name: "драматично" },
      { color: "rose", id: "tag-2", name: "романтика" },
      { color: "sky", id: "tag-3", name: "магія" },
      { color: "honey", id: "tag-4", name: "вампіри" },
      { color: "lavender", id: "tag-5", name: "інтриги" },
    ],
    title: "Двір срібного полум'я",
    year: 2021,
  },
  {
    authors: ["Лі Бардуго"],
    formats: [{ icon: "tablet", label: "Електронна", value: "ebook" }],
    genres: [{ label: "Фентезі" }],
    href: "/books/2/edit",
    id: "2",
    isFavorite: false,
    isInReadingQueue: true,
    ownershipStatus: "owned",
    pagesText: "496 стор.",
    rating: 9,
    readingStatus: "finished",
    status: finished,
    title: "Шістка воронів",
    year: 2015,
  },
  {
    authors: ["Медлін Міллер"],
    formats: [],
    genres: [{ label: "Історична проза" }],
    href: "/books/3/edit",
    id: "3",
    isFavorite: false,
    isInReadingQueue: false,
    ownershipStatus: "want_to_buy",
    pagesText: "352 стор.",
    readingStatus: "want_to_read",
    status: wantToRead,
    title: "Пісня Ахілла",
    year: 2011,
  },
];

const summaryCards: SummaryCard[] = [
  { icon: "library", label: "Усього книг", value: 128 },
  { icon: "book", label: "Читаю", value: 4 },
  { icon: "check-circle", label: "Прочитано", value: 86 },
  { icon: "heart", label: "Улюблених", value: 17 },
];

const noopActions: LibraryActions = {
  isBookPending: () => false,
  onAddTags: async () => ({ affected: 0 }),
  onAddToList: async () => ({ affected: 0 }),
  onAddToQueue: async () => ({ affected: 0 }),
  onChangeOwnership: async () => ({ affected: 0 }),
  onChangeReadingStatus: async () => ({ affected: 0 }),
  onDelete: async () => ({ affected: 0 }),
  onEdit: () => {},
  onRemoveFromQueue: async () => true,
  onSetFavorite: async () => ({ affected: 0 }),
  onToggleFavorite: () => {},
};

const emptyState = {
  desc: "Додай першу книгу, щоб почати збирати свою читацьку колекцію.",
  illu: "empty-library",
  primary: { icon: "plus", label: "Додати книгу" },
  title: "Твоя бібліотека поки порожня",
} as const;

const NO_SEARCH_RESULTS_TITLE = messages.books.library.noSearchResults.title;

const IDLE_ACTIVITY: ContentActivity = {
  allShown: false,
  canLoadMore: false,
  pagination: "none",
  paused: false,
  refetchFailed: false,
  update: "idle",
};

function contentState(
  base: ContentBase,
  activity: Partial<ContentActivity> = {},
): ResolvedContentState {
  return { activity: { ...IDLE_ACTIVITY, ...activity }, base };
}

const errorState = {
  desc: "Спробуй оновити сторінку або повторити запит трохи пізніше.",
  illu: "error-generic",
  primary: { icon: "refresh", label: "Спробувати ще раз" },
  title: "Не вдалося завантажити бібліотеку",
} as const;

const sidebar = (
  <LibrarySummarySidebar
    isLoading={false}
    recentlyAdded={[
      { author: "Холлі Блек", href: "/books/10/edit", id: "10", title: "Жорстокий принц" },
      {
        author: "Брендон Сандерсон",
        href: "/books/11/edit",
        id: "11",
        title: "Народжений туманом",
      },
    ]}
    topGenres={[
      { count: 18, key: "thriller", name: "Трилер" },
      { count: 11, key: "scifi", name: "Наукова фантастика" },
    ]}
    topTags={[{ color: "sage", id: "1", name: "slow burn" }]}
  />
);

const meta = {
  args: {
    actions: noopActions,
    addBookLabel: "Додати книгу",
    allShownLabel: "Усі книги показано",
    baseTotal: 128,
    books,
    contentState: contentState({ kind: "ready" }),
    coverViewLabel: "Переглянути обкладинку у повному розмірі",
    emptyState,
    errorState,
    filterChips: [],
    filteredTotal: 3,
    hasActiveFilters: false,
    hasActiveSearch: false,
    invalidRange: null,
    loadMoreErrorLabel: "Не вдалося завантажити ще книги",
    onAddBook: () => {},
    onClearAll: () => {},
    onClearSearch: () => {},
    onLoadMore: () => {},
    onRetry: () => {},
    onRetryRefetch: () => {},
    onSearch: () => {},
    onSortChange: () => {},
    onViewChange: () => {},
    search: "",
    sidebar,
    sort: "created_desc",
    sortDefault: "created_desc",
    subtitle: "Усі твої книги в одному затишному просторі",
    summaryCards,
    summaryError: null,
    summaryLoading: false,
    title: "Моя бібліотека",
    view: "grid",
  },
  component: BooksLibraryView,
  tags: ["ai-generated"],
  title: "Books/BooksLibraryView",
} satisfies Meta<typeof BooksLibraryView>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Populated: Story = {
  play: async ({ canvas }) => {
    await waitFor(() =>
      expect(canvas.getByRole("heading", { name: "Моя бібліотека" })).toBeVisible(),
    );
    await waitFor(() => expect(canvas.getByText("Двір срібного полум'я")).toBeVisible());
    await waitFor(() => expect(canvas.getByText("3 книги")).toBeVisible());
    await expect(canvas.getByText("Усього книг")).toBeVisible();
  },
};

export const ListView: Story = {
  args: { view: "list" },
  play: async ({ canvas }) => {
    const link = canvas.getByRole("link", { name: "Двір срібного полум'я" });
    await waitFor(() => expect(link).toBeVisible());
    await expect(link).toHaveAttribute("href", "/books/1/edit");
  },
};

export const WithCardMenu: Story = {
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByText("Двір срібного полум'я")).toBeVisible());
    const triggers = canvas.getAllByRole("button", { name: "Дії" });
    await expect(triggers).toHaveLength(3);
    const [firstTrigger] = triggers;
    if (firstTrigger === undefined) throw new Error("expected a card menu trigger");
    await userEvent.click(firstTrigger);
    const menu = within(document.body);
    await waitFor(() =>
      expect(
        menu.getByRole("menuitem", { name: messages.books.library.actions.delete }),
      ).toBeVisible(),
    );
  },
};

export const BulkSelection: Story = {
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByText("Двір срібного полум'я")).toBeVisible());
    await userEvent.click(canvas.getByRole("button", { name: "Вибрати" }));
    const [firstCheckbox] = canvas.getAllByRole("checkbox");
    if (firstCheckbox === undefined) throw new Error("expected a selection checkbox");
    await userEvent.click(firstCheckbox);
    await waitFor(() => expect(canvas.getAllByText("Обрано 1 книгу").length).toBeGreaterThan(1));
    await waitFor(() =>
      expect(canvas.getByRole("button", { name: "Додати до списку" })).toBeVisible(),
    );
  },
};

export const WithLoadMore: Story = {
  args: {
    contentState: contentState({ kind: "ready" }, { canLoadMore: true, pagination: "idle" }),
    filteredTotal: 12,
    onLoadMore: fn(),
  },
  play: async ({ args, canvas }) => {
    await expect(canvas.getByText("Показано 3 з 12 книг")).toBeVisible();
    const sentinel = canvas.getAllByRole("status").find((status) => status.textContent === "");
    if (sentinel === undefined) throw new Error("expected the load-more sentinel");
    sentinel.scrollIntoView();

    await waitFor(() => expect(args.onLoadMore).toHaveBeenCalled());
    await expect(canvas.queryByText("Усі книги показано")).toBeNull();
  },
};

export const AllBooksShown: Story = {
  args: { contentState: contentState({ kind: "ready" }, { allShown: true }), onLoadMore: fn() },
  play: async ({ args, canvas }) => {
    await expect(canvas.getByText("Усі книги показано")).toBeVisible();
    await expect(canvas.getAllByRole("status")).toHaveLength(1);
    await expect(args.onLoadMore).not.toHaveBeenCalled();
  },
};

export const LoadMoreError: Story = {
  args: {
    contentState: contentState({ kind: "ready" }, { canLoadMore: true, pagination: "error" }),
    filteredTotal: 12,
    onLoadMore: fn(),
  },
  play: async ({ args, canvas }) => {
    const alert = await canvas.findByRole("alert");
    await expect(within(alert).getByText("Не вдалося завантажити ще книги")).toBeVisible();

    const retry = within(alert).getByRole("button", { name: "Повторити" });
    await waitFor(() => expect(retry).toHaveFocus());
    await userEvent.click(retry);

    await expect(args.onLoadMore).toHaveBeenCalled();
  },
};

export const Loading: Story = {
  args: {
    books: [],
    contentState: contentState({ kind: "loading", paused: false, reason: "initial" }),
    summaryLoading: true,
  },
  play: async ({ canvasElement }) => {
    const skeletons = canvasElement.querySelectorAll('[data-slot="skeleton"]');
    await expect(skeletons.length).toBeGreaterThan(0);
  },
};

export const Empty: Story = {
  args: {
    baseTotal: 0,
    books: [],
    contentState: contentState({ kind: "empty", reason: "initial" }),
    filteredTotal: 0,
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("heading", { name: "Твоя бібліотека поки порожня" }),
    ).toBeVisible();
  },
};

export const EmptyLibraryWithActiveSearch: Story = {
  args: {
    baseTotal: 0,
    books: [],
    contentState: contentState({ kind: "empty", reason: "initial" }),
    filteredTotal: 0,
    hasActiveSearch: true,
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("heading", { name: "Твоя бібліотека поки порожня" }),
    ).toBeVisible();
    await expect(canvas.queryByRole("heading", { name: NO_SEARCH_RESULTS_TITLE })).toBeNull();
  },
};

export const NoSearchResults: Story = {
  args: {
    books: [],
    contentState: contentState({ kind: "empty", reason: "search" }),
    filteredTotal: 0,
    hasActiveSearch: true,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: NO_SEARCH_RESULTS_TITLE })).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Очистити пошук" })).toBeVisible();
  },
};

export const NoFilteredResults: Story = {
  args: {
    books: [],
    contentState: contentState({ kind: "empty", reason: "filters" }),
    filteredTotal: 0,
    hasActiveFilters: true,
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("heading", { name: "Немає книг за вибраними фільтрами" }),
    ).toBeVisible();
    await expect(
      canvas.getByRole("button", { name: messages.common.contentState.resetFilters }),
    ).toBeVisible();
  },
};

export const ErrorState: Story = {
  args: { books: [], contentState: contentState({ kind: "error" }) },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("heading", { name: "Не вдалося завантажити бібліотеку" }),
    ).toBeVisible();
  },
};

function MockLink({
  children,
  className,
  href,
}: {
  children?: React.ReactNode;
  className?: string;
  href: string;
}) {
  return (
    <a className={className} data-mock-link="true" href={href}>
      {children}
    </a>
  );
}

export const WithLinkComponent: Story = {
  args: { linkComponent: MockLink },
  play: async ({ canvas }) => {
    const link = canvas.getByRole("link", { name: "Двір срібного полум'я" });
    await waitFor(() => expect(link).toBeVisible());
    await expect(link).toHaveAttribute("data-mock-link", "true");
    await expect(link).toHaveAttribute("href", "/books/1/edit");
  },
};
