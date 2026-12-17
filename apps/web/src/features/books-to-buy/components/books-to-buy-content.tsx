"use client";

import type { WishlistBookView } from "@app/shared";
import type { Ref } from "react";

import { useTranslations } from "next-intl";

import type { LibraryBookLabels, LibraryPresence } from "@/features/books";
import type { EmptyReason, ResolvedContentState } from "@/lib/content-state";

import { EmptyState } from "@/components/empty-state";
import { RefreshingRegion } from "@/components/refreshing-region";
import { Skeleton } from "@/components/ui/skeleton";
import { toLibraryBook } from "@/features/books";
import { assertNever } from "@/lib/assert-never";

import type { WishlistViewMode } from "../model/books-to-buy-derive";

import { BooksToBuyRow } from "./books-to-buy-row";

const SKELETON_COUNT = 6;

type BooksToBuyContentProps = {
  books: WishlistBookView[];
  libraryPresence: LibraryPresence;
  onAddBook: () => void;
  onClearAll: () => void;
  onClearSearch: () => void;
  onOpenLibrary: () => void;
  onRetry: () => void;
  retryButtonRef: Ref<HTMLButtonElement>;
  state: ResolvedContentState;
  view?: WishlistViewMode;
};

type BooksToBuyEmptyProps = Pick<
  BooksToBuyContentProps,
  | "libraryPresence"
  | "onAddBook"
  | "onClearAll"
  | "onClearSearch"
  | "onOpenLibrary"
  | "retryButtonRef"
> & {
  reason: EmptyReason;
  view: WishlistViewMode;
};

export function BooksToBuyContent({
  books,
  libraryPresence,
  onAddBook,
  onClearAll,
  onClearSearch,
  onOpenLibrary,
  onRetry,
  retryButtonRef,
  state,
  view = "grid",
}: BooksToBuyContentProps) {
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

  switch (state.base.kind) {
    case "empty":
      return (
        <BooksToBuyEmpty
          libraryPresence={libraryPresence}
          onAddBook={onAddBook}
          onClearAll={onClearAll}
          onClearSearch={onClearSearch}
          onOpenLibrary={onOpenLibrary}
          reason={state.base.reason}
          retryButtonRef={retryButtonRef}
          view={view}
        />
      );
    case "error":
    case "restricted":
    case "unavailable":
      return <BooksToBuyError onRetry={onRetry} retryButtonRef={retryButtonRef} />;
    case "loading":
      return <BooksToBuySkeleton view={view} />;
    case "ready":
      return (
        <RefreshingRegion isRefreshing={state.activity.update === "updating-criteria"}>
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
    default:
      return assertNever(state.base);
  }
}

function BooksToBuyEmpty({
  libraryPresence,
  onAddBook,
  onClearAll,
  onClearSearch,
  onOpenLibrary,
  reason,
  retryButtonRef,
  view,
}: BooksToBuyEmptyProps) {
  const t = useTranslations("booksToBuy");
  const tContent = useTranslations("common.contentState");
  const tSearch = useTranslations("common.collection.search");

  switch (reason) {
    case "combined":
      return (
        <EmptyState
          onPrimary={onClearAll}
          state={{
            desc: t("noResults.description"),
            illu: "empty-search",
            primary: { icon: "refresh", label: tContent("clearAllCriteria") },
            title: t("noResults.title"),
          }}
        />
      );
    case "contextual":
    case "neutral":
      return (
        <EmptyState
          state={{
            desc: "",
            illu: "empty-search",
            illuSize: "sm",
            title: tContent("neutral.title"),
          }}
        />
      );
    case "filters":
      return (
        <EmptyState
          onPrimary={onClearAll}
          state={{
            desc: tContent("filters.description"),
            illu: "empty-search",
            primary: { icon: "refresh", label: tContent("resetFilters") },
            title: tContent("filters.title"),
          }}
        />
      );
    case "initial":
      return (
        <WishlistFirstUse
          libraryPresence={libraryPresence}
          onAddBook={onAddBook}
          onOpenLibrary={onOpenLibrary}
          retryButtonRef={retryButtonRef}
          view={view}
        />
      );
    case "search":
      return (
        <EmptyState
          onPrimary={onClearSearch}
          state={{
            desc: tContent("search.description"),
            illu: "empty-search",
            illuSize: "sm",
            primary: { icon: "x", label: tSearch("clear") },
            title: tContent("search.title"),
          }}
        />
      );
    default:
      return assertNever(reason);
  }
}

function BooksToBuyError({
  onRetry,
  retryButtonRef,
}: {
  onRetry: () => void;
  retryButtonRef: Ref<HTMLButtonElement>;
}) {
  const t = useTranslations("booksToBuy.error");

  return (
    <div aria-live="assertive" role="alert">
      <EmptyState
        onPrimary={onRetry}
        primaryRef={retryButtonRef}
        state={{
          desc: t("description"),
          illu: "error-generic",
          primary: { icon: "refresh", label: t("retry") },
          title: t("title"),
        }}
      />
    </div>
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

function WishlistFirstUse({
  libraryPresence,
  onAddBook,
  onOpenLibrary,
  retryButtonRef,
  view,
}: Pick<
  BooksToBuyEmptyProps,
  "libraryPresence" | "onAddBook" | "onOpenLibrary" | "retryButtonRef" | "view"
>) {
  const t = useTranslations("booksToBuy.empty");

  switch (libraryPresence.kind) {
    case "error":
      return <BooksToBuyError onRetry={libraryPresence.retry} retryButtonRef={retryButtonRef} />;
    case "pending":
      return <BooksToBuySkeleton view={view} />;
    case "ready":
      return (
        <EmptyState
          onPrimary={onAddBook}
          onSecondary={onOpenLibrary}
          state={{
            desc: t("description"),
            illu: "empty-purchases",
            primary: { icon: "plus", label: t("cta") },
            secondary:
              libraryPresence.total > 0 ? { icon: "book", label: t("secondary") } : undefined,
            title: t("title"),
          }}
        />
      );
    default:
      return assertNever(libraryPresence);
  }
}
