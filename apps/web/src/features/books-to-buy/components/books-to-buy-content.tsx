"use client";

import type { WishlistBookView } from "@app/shared";
import type { Ref } from "react";

import { useTranslations } from "next-intl";

import type { LibraryBookLabels, LibraryPresence } from "@/features/books";
import type { EmptyStateEntry } from "@/lib/empty-states";

import { EmptyState } from "@/components/empty-state";
import { RefreshingRegion } from "@/components/refreshing-region";
import { Skeleton } from "@/components/ui/skeleton";
import { toLibraryBook } from "@/features/books";

import type { WishlistViewMode } from "../model/books-to-buy-derive";

import { BooksToBuyRow } from "./books-to-buy-row";

const SKELETON_COUNT = 6;

type BooksToBuyContentProps = {
  books: WishlistBookView[];
  hasActiveFilters: boolean;
  hasAnyBooks: boolean;
  isError: boolean;
  isPending: boolean;
  isRefreshing: boolean;
  libraryPresence: LibraryPresence;
  onAddBook: () => void;
  onClearAll: () => void;
  onClearSearch: () => void;
  onOpenLibrary: () => void;
  onRetry: () => void;
  retryButtonRef: Ref<HTMLButtonElement>;
  view?: WishlistViewMode;
};

export function BooksToBuyContent({
  books,
  hasActiveFilters,
  hasAnyBooks,
  isError,
  isPending,
  isRefreshing,
  libraryPresence,
  onAddBook,
  onClearAll,
  onClearSearch,
  onOpenLibrary,
  onRetry,
  retryButtonRef,
  view = "grid",
}: BooksToBuyContentProps) {
  const t = useTranslations("booksToBuy");
  const tFilters = useTranslations("common.filters");
  const tSearch = useTranslations("common.collection.search");
  const tAgeCategory = useTranslations("books.classification.ageCategoryLabels");
  const tFormat = useTranslations("books.format.options");
  const tLibrary = useTranslations("books.library");
  const tOwnership = useTranslations("books.ownershipStatus.options");
  const tStatus = useTranslations("books.readingStatus.options");
  const labels: LibraryBookLabels = {
    ageBadge18Plus: tAgeCategory("18_plus"),
    borrowedFrom: (name: string) => tLibrary("card.borrowedFrom", { name }),
    formatLabel: (value) => tFormat(value),
    genreName: (key: string) => key,
    lentTo: (name: string) => tLibrary("card.lentTo", { name }),
    ownershipLabel: (value) => tOwnership(value),
    pagesText: (value: number) => tLibrary("meta.pages", { value }),
    progressAriaLabel: (current: number, total: number) =>
      tLibrary("progress.ariaLabel", { current, total }),
    progressUnit: tLibrary("progress.unit"),
    ratingLabel: (value: number) => tLibrary("rating.ariaLabel", { value }),
    seriesPosition: (position: number, total: number) =>
      tLibrary("card.seriesPosition", { position, total }),
    statusLabel: (value) => tStatus(value),
  };

  const errorState: EmptyStateEntry = {
    desc: t("error.description"),
    illu: "error-generic",
    primary: { icon: "refresh", label: t("error.retry") },
    title: t("error.title"),
  };

  if (isError) {
    return (
      <div aria-live="assertive" role="alert">
        <EmptyState onPrimary={onRetry} primaryRef={retryButtonRef} state={errorState} />
      </div>
    );
  }

  if (isPending) {
    return <BooksToBuySkeleton view={view} />;
  }

  if (!hasAnyBooks) {
    if (libraryPresence.kind === "pending") return <BooksToBuySkeleton view={view} />;
    if (libraryPresence.kind === "error") {
      return (
        <div aria-live="assertive" role="alert">
          <EmptyState
            onPrimary={libraryPresence.retry}
            primaryRef={retryButtonRef}
            state={errorState}
          />
        </div>
      );
    }
    const emptyState: EmptyStateEntry = {
      desc: t("empty.description"),
      illu: "empty-purchases",
      primary: { icon: "plus", label: t("empty.cta") },
      secondary:
        libraryPresence.total > 0 ? { icon: "book", label: t("empty.secondary") } : undefined,
      title: t("empty.title"),
    };
    return <EmptyState onPrimary={onAddBook} onSecondary={onOpenLibrary} state={emptyState} />;
  }

  if (books.length === 0) {
    const noResultsState: EmptyStateEntry = {
      desc: t("noResults.description"),
      illu: "empty-search",
      primary: hasActiveFilters
        ? { icon: "refresh", label: tFilters("clearAll") }
        : { icon: "x", label: tSearch("clear") },
      title: t("noResults.title"),
    };
    return (
      <RefreshingRegion isRefreshing={isRefreshing}>
        <EmptyState
          onPrimary={hasActiveFilters ? onClearAll : onClearSearch}
          state={noResultsState}
        />
      </RefreshingRegion>
    );
  }

  return (
    <RefreshingRegion isRefreshing={isRefreshing}>
      <ul
        className={
          view === "grid"
            ? "grid grid-cols-2 gap-5 max-sm:gap-3 xl:grid-cols-3"
            : "flex flex-col gap-2.5"
        }
      >
        {books.map((book) => (
          <li key={book.id}>
            <BooksToBuyRow book={book} libraryBook={toLibraryBook(book, labels)} view={view} />
          </li>
        ))}
      </ul>
    </RefreshingRegion>
  );
}

function BooksToBuySkeleton({ view }: { view: WishlistViewMode }) {
  if (view === "list") {
    return (
      <div aria-busy className="flex flex-col gap-2.5">
        {Array.from({ length: SKELETON_COUNT }, (_, index) => (
          <div
            className="flex min-h-[9.5rem] items-stretch gap-3.5 rounded-xl border border-border bg-card p-3 shadow-card"
            key={index}
          >
            <Skeleton className="w-24 shrink-0 rounded-lg" />
            <div className="flex flex-1 flex-col gap-2 py-1">
              <Skeleton className="h-4 w-2/5" />
              <Skeleton className="h-3 w-1/4" />
              <Skeleton className="mt-auto h-9 w-full max-w-sm" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div aria-busy className="grid grid-cols-2 gap-5 max-sm:gap-3 xl:grid-cols-3">
      {Array.from({ length: SKELETON_COUNT }, (_, index) => (
        <div
          className="flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-card"
          key={index}
        >
          <Skeleton className="aspect-[3/4] w-full rounded-none" />
          <div className="flex flex-col gap-2 p-4 max-sm:px-2">
            <Skeleton className="h-5 w-4/5" />
            <Skeleton className="h-3 w-1/2" />
            <Skeleton className="mt-2 h-8 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}
