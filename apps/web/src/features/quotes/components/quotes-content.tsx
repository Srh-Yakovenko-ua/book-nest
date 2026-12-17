"use client";

import type { Nullable, QuoteView } from "@app/shared";
import type { Ref } from "react";

import { useTranslations } from "next-intl";

import type { UiIconName } from "@/components/icons";
import type { CollectionPresence } from "@/lib/collection-presence";
import type { CollectionLoadingAnnouncer } from "@/lib/collection-results";
import type { EmptyReason, ResolvedContentState } from "@/lib/content-state";
import type { EmptyStateEntry } from "@/lib/empty-states";

import { EmptyState } from "@/components/empty-state";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { RefreshingRegion } from "@/components/refreshing-region";
import { Skeleton } from "@/components/ui/skeleton";
import { assertNever } from "@/lib/assert-never";
import { cn } from "@/lib/utils";

import type { QuotesViewMode } from "../model/quotes-query";

import { QuoteArchiveCard } from "./quote/quote-archive-card";
import { QUOTE_CARD_SHELL } from "./quote/quote-card-shell";

const SKELETON_COUNT = 6;

type QuotesContentProps = {
  firstQuoteCreate: Nullable<() => void>;
  libraryPresence: CollectionPresence;
  listIdentity: string;
  loadingAnnouncer: CollectionLoadingAnnouncer;
  onAddFirstBook: () => void;
  onClearAll: () => void;
  onClearSearch: () => void;
  onLoadMore: () => void;
  onOpenBooks: () => void;
  onRetry: () => void;
  quotes: QuoteView[];
  retryButtonRef: Ref<HTMLButtonElement>;
  state: ResolvedContentState;
  view: QuotesViewMode;
};

type QuotesEmptyProps = Pick<
  QuotesContentProps,
  | "firstQuoteCreate"
  | "libraryPresence"
  | "onAddFirstBook"
  | "onClearAll"
  | "onClearSearch"
  | "onOpenBooks"
  | "retryButtonRef"
  | "view"
> & { reason: EmptyReason };

type QuotesNoResultsReason = Extract<EmptyReason, "combined" | "filters" | "search">;

const NO_RESULTS_RECOVERY = {
  combined: { clears: "all", icon: "refresh", labelKey: "contentState.clearAllCriteria" },
  filters: { clears: "all", icon: "refresh", labelKey: "contentState.resetFilters" },
  search: { clears: "search", icon: "x", labelKey: "collection.search.clear" },
} as const satisfies Record<
  QuotesNoResultsReason,
  { clears: "all" | "search"; icon: UiIconName; labelKey: string }
>;

export function QuotesContent({
  firstQuoteCreate,
  libraryPresence,
  listIdentity,
  loadingAnnouncer,
  onAddFirstBook,
  onClearAll,
  onClearSearch,
  onLoadMore,
  onOpenBooks,
  onRetry,
  quotes,
  retryButtonRef,
  state,
  view,
}: QuotesContentProps) {
  const t = useTranslations("quotes");

  switch (state.base.kind) {
    case "empty":
      return (
        <QuotesEmpty
          firstQuoteCreate={firstQuoteCreate}
          libraryPresence={libraryPresence}
          onAddFirstBook={onAddFirstBook}
          onClearAll={onClearAll}
          onClearSearch={onClearSearch}
          onOpenBooks={onOpenBooks}
          reason={state.base.reason}
          retryButtonRef={retryButtonRef}
          view={view}
        />
      );
    case "error":
    case "restricted":
    case "unavailable":
      return <QuotesLoadError onRetry={onRetry} retryButtonRef={retryButtonRef} />;
    case "loading":
      return <QuotesSkeleton loadingAnnouncer={loadingAnnouncer} view={view} />;
    case "ready":
      return (
        <div className="flex flex-col gap-6">
          <RefreshingRegion isRefreshing={state.activity.update === "updating-criteria"}>
            <ul
              className={cn(
                "grid grid-cols-1 items-start gap-4",
                view === "grid" && "md:grid-cols-2",
              )}
              key={listIdentity}
            >
              {quotes.map((quote) => (
                <li className="flex min-w-0" key={quote.id}>
                  <QuoteArchiveCard quote={quote} />
                </li>
              ))}
            </ul>
          </RefreshingRegion>

          <InfiniteScrollFooter
            allShownLabel={state.activity.allShown ? t("allShown") : undefined}
            autoLoad={state.activity.canLoadMore}
            className="pt-2 text-center"
            errorLabel={t("loadMoreError")}
            onLoadMore={onLoadMore}
            state={state.activity.pagination}
          />
        </div>
      );
    default:
      return assertNever(state.base);
  }
}

function QuotesEmpty({
  firstQuoteCreate,
  libraryPresence,
  onAddFirstBook,
  onClearAll,
  onClearSearch,
  onOpenBooks,
  reason,
  retryButtonRef,
  view,
}: QuotesEmptyProps) {
  switch (reason) {
    case "combined":
    case "filters":
    case "search":
      return (
        <QuotesNoResults onClearAll={onClearAll} onClearSearch={onClearSearch} reason={reason} />
      );
    case "contextual":
    case "initial":
    case "neutral":
      return (
        <QuotesFirstStep
          firstQuoteCreate={firstQuoteCreate}
          libraryPresence={libraryPresence}
          onAddFirstBook={onAddFirstBook}
          onOpenBooks={onOpenBooks}
          retryButtonRef={retryButtonRef}
          view={view}
        />
      );
    default:
      return assertNever(reason);
  }
}

function QuotesFirstStep({
  firstQuoteCreate,
  libraryPresence,
  onAddFirstBook,
  onOpenBooks,
  retryButtonRef,
  view,
}: Omit<QuotesEmptyProps, "onClearAll" | "onClearSearch" | "reason">) {
  const t = useTranslations("quotes");
  const tBooks = useTranslations("books");

  switch (libraryPresence.kind) {
    case "error":
      return <QuotesLoadError onRetry={libraryPresence.retry} retryButtonRef={retryButtonRef} />;
    case "pending":
      return <QuotesSkeleton loadingAnnouncer="content" view={view} />;
    case "ready": {
      if (libraryPresence.total === 0) {
        const noBooksState: EmptyStateEntry = {
          desc: t("empty.noBooks.description"),
          illu: "empty-quotes",
          primary: { icon: "plus", label: tBooks("firstBook.cta") },
          title: t("empty.noBooks.title"),
        };
        return <EmptyState onPrimary={onAddFirstBook} state={noBooksState} />;
      }
      const emptyState: EmptyStateEntry = {
        desc: t("empty.description"),
        illu: "empty-quotes",
        primary: firstQuoteCreate === null ? undefined : { icon: "plus", label: t("actions.add") },
        secondary: { icon: "book", label: t("empty.secondary") },
        title: t("empty.title"),
      };
      return (
        <EmptyState
          onPrimary={firstQuoteCreate ?? undefined}
          onSecondary={onOpenBooks}
          state={emptyState}
        />
      );
    }
    default:
      return assertNever(libraryPresence);
  }
}

function QuotesLoadError({
  onRetry,
  retryButtonRef,
}: Pick<QuotesContentProps, "onRetry" | "retryButtonRef">) {
  const t = useTranslations("quotes");
  const errorState: EmptyStateEntry = {
    desc: t("error.description"),
    illu: "error-generic",
    primary: { icon: "refresh", label: t("actions.retry") },
    title: t("error.load"),
  };

  return (
    <div aria-live="assertive" role="alert">
      <EmptyState onPrimary={onRetry} primaryRef={retryButtonRef} state={errorState} />
    </div>
  );
}

function QuotesNoResults({
  onClearAll,
  onClearSearch,
  reason,
}: Pick<QuotesContentProps, "onClearAll" | "onClearSearch"> & { reason: QuotesNoResultsReason }) {
  const t = useTranslations("quotes.noResults");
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

function QuotesSkeleton({
  loadingAnnouncer,
  view,
}: {
  loadingAnnouncer: CollectionLoadingAnnouncer;
  view: QuotesViewMode;
}) {
  const t = useTranslations("quotes");
  const announcesLoading = loadingAnnouncer === "content";

  return (
    <div
      aria-busy
      className={cn("grid grid-cols-1 items-start gap-4", view === "grid" && "md:grid-cols-2")}
      role={announcesLoading ? "status" : undefined}
    >
      {announcesLoading ? <span className="sr-only">{t("loading")}</span> : null}
      {Array.from({ length: SKELETON_COUNT }, (_, index) => (
        <div className={cn(QUOTE_CARD_SHELL.base, QUOTE_CARD_SHELL.fixedHeight)} key={index}>
          <div className="flex items-center gap-3">
            <Skeleton className="aspect-[3/4] w-10 shrink-0 rounded-md" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-3.5 w-2/5" />
              <Skeleton className="h-3 w-1/4" />
            </div>
          </div>
          <Skeleton className="h-16 w-full rounded-lg" />
          <Skeleton className="h-3 w-1/3" />
        </div>
      ))}
    </div>
  );
}
