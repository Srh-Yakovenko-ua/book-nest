"use client";

import type { BookView } from "@app/shared";
import type { Ref } from "react";

import { DEDICATIONS_PAGE_SIZE_DEFAULT } from "@app/shared";
import { useTranslations } from "next-intl";

import type { UiIconName } from "@/components/icons";
import type { CollectionPresence } from "@/lib/collection-presence";
import type { EmptyReason, ResolvedContentState } from "@/lib/content-state";
import type { EmptyStateEntry } from "@/lib/empty-states";

import { EmptyState } from "@/components/empty-state";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { RefreshingRegion } from "@/components/refreshing-region";
import { Skeleton } from "@/components/ui/skeleton";
import { assertNever } from "@/lib/assert-never";

import type { DedicationView } from "../model/dedications-query";

import { DedicationCard } from "./dedication-card";
import { DedicationRow } from "./dedication-row";

const SKELETON_COUNT = DEDICATIONS_PAGE_SIZE_DEFAULT;

type DedicationsContentProps = {
  books: BookView[];
  libraryPresence: CollectionPresence;
  onAddFirstBook: () => void;
  onChooseBook: () => void;
  onClearAll: () => void;
  onClearSearch: () => void;
  onLoadMore: () => void;
  onOpenDedication: (book: BookView) => void;
  onRetry: () => void;
  retryButtonRef: Ref<HTMLButtonElement>;
  state: ResolvedContentState;
  view: DedicationView;
};

type DedicationsEmptyProps = Pick<
  DedicationsContentProps,
  | "libraryPresence"
  | "onAddFirstBook"
  | "onChooseBook"
  | "onClearAll"
  | "onClearSearch"
  | "retryButtonRef"
  | "view"
> & { reason: EmptyReason };

type DedicationsNoResultsReason = Extract<EmptyReason, "combined" | "filters" | "search">;

const NO_RESULTS_RECOVERY = {
  combined: { clears: "all", icon: "refresh", labelKey: "contentState.clearAllCriteria" },
  filters: { clears: "all", icon: "refresh", labelKey: "contentState.resetFilters" },
  search: { clears: "search", icon: "x", labelKey: "collection.search.clear" },
} as const satisfies Record<
  DedicationsNoResultsReason,
  { clears: "all" | "search"; icon: UiIconName; labelKey: string }
>;

export function DedicationsContent({
  books,
  libraryPresence,
  onAddFirstBook,
  onChooseBook,
  onClearAll,
  onClearSearch,
  onLoadMore,
  onOpenDedication,
  onRetry,
  retryButtonRef,
  state,
  view,
}: DedicationsContentProps) {
  const t = useTranslations("dedications");

  switch (state.base.kind) {
    case "empty":
      return (
        <DedicationsEmpty
          libraryPresence={libraryPresence}
          onAddFirstBook={onAddFirstBook}
          onChooseBook={onChooseBook}
          onClearAll={onClearAll}
          onClearSearch={onClearSearch}
          reason={state.base.reason}
          retryButtonRef={retryButtonRef}
          view={view}
        />
      );
    case "error":
    case "restricted":
    case "unavailable":
      return <DedicationsLoadError onRetry={onRetry} retryButtonRef={retryButtonRef} />;
    case "loading":
      return <DedicationsSkeleton view={view} />;
    case "ready":
      return (
        <>
          <RefreshingRegion isRefreshing={state.activity.update === "updating-criteria"}>
            {view === "list" ? (
              <ul className="flex flex-col gap-3">
                {books.map((book) => (
                  <li key={book.id}>
                    <DedicationRow book={book} onOpen={() => onOpenDedication(book)} />
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {books.map((book) => (
                  <li className="flex" key={book.id}>
                    <DedicationCard book={book} onOpen={() => onOpenDedication(book)} />
                  </li>
                ))}
              </ul>
            )}
          </RefreshingRegion>
          <InfiniteScrollFooter
            allShownLabel={state.activity.allShown ? t("allShown") : undefined}
            autoLoad={state.activity.canLoadMore}
            className="text-center"
            errorLabel={t("loadMoreError")}
            onLoadMore={onLoadMore}
            state={state.activity.pagination}
          />
        </>
      );
    default:
      return assertNever(state.base);
  }
}

function DedicationsEmpty({
  libraryPresence,
  onAddFirstBook,
  onChooseBook,
  onClearAll,
  onClearSearch,
  reason,
  retryButtonRef,
  view,
}: DedicationsEmptyProps) {
  switch (reason) {
    case "combined":
    case "filters":
    case "search":
      return (
        <DedicationsNoResults
          onClearAll={onClearAll}
          onClearSearch={onClearSearch}
          reason={reason}
        />
      );
    case "contextual":
    case "initial":
    case "neutral":
      return (
        <DedicationsFirstStep
          libraryPresence={libraryPresence}
          onAddFirstBook={onAddFirstBook}
          onChooseBook={onChooseBook}
          retryButtonRef={retryButtonRef}
          view={view}
        />
      );
    default:
      return assertNever(reason);
  }
}

function DedicationsFirstStep({
  libraryPresence,
  onAddFirstBook,
  onChooseBook,
  retryButtonRef,
  view,
}: Omit<DedicationsEmptyProps, "onClearAll" | "onClearSearch" | "reason">) {
  const t = useTranslations("dedications");
  const tBooks = useTranslations("books");

  switch (libraryPresence.kind) {
    case "error":
      return (
        <DedicationsLoadError onRetry={libraryPresence.retry} retryButtonRef={retryButtonRef} />
      );
    case "pending":
      return <DedicationsSkeleton view={view} />;
    case "ready": {
      if (libraryPresence.total === 0) {
        const noBooksState: EmptyStateEntry = {
          desc: t("empty.noBooks.description"),
          illu: "empty-dedications",
          primary: { icon: "plus", label: tBooks("firstBook.cta") },
          title: t("empty.noBooks.title"),
        };
        return <EmptyState onPrimary={onAddFirstBook} state={noBooksState} />;
      }
      const emptyState: EmptyStateEntry = {
        desc: t("empty.description"),
        illu: "empty-dedications",
        primary: { icon: "book", label: t("empty.cta") },
        title: t("empty.title"),
      };
      return <EmptyState onPrimary={onChooseBook} state={emptyState} />;
    }
    default:
      return assertNever(libraryPresence);
  }
}

function DedicationsLoadError({
  onRetry,
  retryButtonRef,
}: Pick<DedicationsContentProps, "onRetry" | "retryButtonRef">) {
  const t = useTranslations("dedications");
  const errorState: EmptyStateEntry = {
    desc: t("error.description"),
    illu: "error-generic",
    primary: { icon: "refresh", label: t("error.retry") },
    title: t("error.title"),
  };

  return (
    <div aria-live="assertive" role="alert">
      <EmptyState onPrimary={onRetry} primaryRef={retryButtonRef} state={errorState} />
    </div>
  );
}

function DedicationsNoResults({
  onClearAll,
  onClearSearch,
  reason,
}: Pick<DedicationsContentProps, "onClearAll" | "onClearSearch"> & {
  reason: DedicationsNoResultsReason;
}) {
  const t = useTranslations("dedications.noResults");
  const tCommon = useTranslations("common");
  const recovery = NO_RESULTS_RECOVERY[reason];
  const copy =
    reason === "combined"
      ? { desc: t("description"), title: t("title") }
      : {
          desc: tCommon(`contentState.${reason}.description`),
          title: tCommon(`contentState.${reason}.title`),
        };

  return (
    <EmptyState
      onPrimary={recovery.clears === "search" ? onClearSearch : onClearAll}
      state={{
        ...copy,
        illu: "empty-search",
        primary: { icon: recovery.icon, label: tCommon(recovery.labelKey) },
      }}
    />
  );
}

function DedicationsSkeleton({ view }: { view: DedicationView }) {
  if (view === "list") {
    return (
      <div aria-busy className="flex flex-col gap-3">
        {Array.from({ length: SKELETON_COUNT }, (_, index) => (
          <Skeleton className="h-28 w-full rounded-[18px]" key={index} />
        ))}
      </div>
    );
  }

  return (
    <div aria-busy className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: SKELETON_COUNT }, (_, index) => (
        <div
          className="flex flex-col gap-3 rounded-[18px] border border-border bg-card p-4 shadow-card"
          key={index}
        >
          <div className="flex items-start gap-3">
            <Skeleton className="aspect-[3/4] w-12 shrink-0 rounded-md" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-3/5" />
              <Skeleton className="h-3 w-2/5" />
            </div>
          </div>
          <Skeleton className="h-24 w-full rounded-md" />
          <Skeleton className="h-7 w-24 rounded-md" />
        </div>
      ))}
    </div>
  );
}
