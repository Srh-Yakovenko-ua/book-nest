"use client";

import type { Ref } from "react";

import { useTranslations } from "next-intl";

import type { LibraryPresence } from "@/features/books";
import type { CollectionLoadingAnnouncer } from "@/lib/collection-results";
import type { ContentActivity, EmptyReason } from "@/lib/content-state";
import type { EmptyStateEntry } from "@/lib/empty-states";

import { EmptyState } from "@/components/empty-state";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { RefreshingRegion } from "@/components/refreshing-region";
import { Skeleton } from "@/components/ui/skeleton";
import { assertNever } from "@/lib/assert-never";

import type { GenresListState } from "../model/genres-list-state";

import { GenreCard } from "./genre-card";

const GENRES_GRID = {
  className: "grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3",
  skeletonCount: 6,
  skeletonCovers: 4,
} as const;

type GenresContentProps = {
  libraryPresence: LibraryPresence;
  loadingAnnouncer: CollectionLoadingAnnouncer;
  onAddFirstBook: () => void;
  onClearAll: () => void;
  onClearSearch: () => void;
  onLoadMore: () => void;
  onOpenLibrary: () => void;
  onRetry: () => void;
  retryButtonRef: Ref<HTMLButtonElement>;
  state: GenresListState;
};

export function GenresContent({
  libraryPresence,
  loadingAnnouncer,
  onAddFirstBook,
  onClearAll,
  onClearSearch,
  onLoadMore,
  onOpenLibrary,
  onRetry,
  retryButtonRef,
  state,
}: GenresContentProps) {
  const { base } = state;

  switch (base.kind) {
    case "empty":
      if (base.reason === "initial") {
        return (
          <GenresLibraryEmpty
            onAddFirstBook={onAddFirstBook}
            onOpenLibrary={onOpenLibrary}
            presence={libraryPresence}
            retryButtonRef={retryButtonRef}
          />
        );
      }
      return (
        <GenresEmpty onClearAll={onClearAll} onClearSearch={onClearSearch} reason={base.reason} />
      );
    case "error":
    case "restricted":
    case "unavailable":
      return <GenresError onRetry={onRetry} retryButtonRef={retryButtonRef} />;
    case "loading":
      return <GenresGridSkeleton loadingAnnouncer={loadingAnnouncer} />;
    case "ready":
      return <GenresGrid activity={state.activity} genres={state.genres} onLoadMore={onLoadMore} />;
    default:
      return assertNever(base);
  }
}

function GenresEmpty({
  onClearAll,
  onClearSearch,
  reason,
}: {
  onClearAll: () => void;
  onClearSearch: () => void;
  reason: Exclude<EmptyReason, "initial">;
}) {
  const t = useTranslations("genres.states");
  const tContent = useTranslations("common.contentState");

  switch (reason) {
    case "combined": {
      const entry: EmptyStateEntry = {
        desc: tContent("combined.description"),
        illu: "empty-search",
        primary: { icon: "refresh", label: tContent("clearAllCriteria") },
        title: t("emptyFilters.title"),
      };
      return <EmptyState onPrimary={onClearAll} state={entry} />;
    }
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
    case "filters": {
      const entry: EmptyStateEntry = {
        desc: t("emptyFilters.description"),
        illu: "empty-search",
        primary: { icon: "refresh", label: tContent("resetFilters") },
        title: t("emptyFilters.title"),
      };
      return <EmptyState onPrimary={onClearAll} state={entry} />;
    }
    case "search": {
      const entry: EmptyStateEntry = {
        desc: t("emptySearch.description"),
        illu: "empty-search",
        primary: { icon: "x", label: t("emptySearch.action") },
        title: t("emptySearch.title"),
      };
      return <EmptyState onPrimary={onClearSearch} state={entry} />;
    }
    default:
      return assertNever(reason);
  }
}

function GenresError({
  onRetry,
  retryButtonRef,
}: {
  onRetry: () => void;
  retryButtonRef: Ref<HTMLButtonElement>;
}) {
  const t = useTranslations("genres.states.error");
  const entry: EmptyStateEntry = {
    desc: t("description"),
    illu: "error-generic",
    primary: { icon: "refresh", label: t("retry") },
    title: t("title"),
  };

  return (
    <div aria-live="assertive" role="alert">
      <EmptyState onPrimary={onRetry} primaryRef={retryButtonRef} state={entry} />
    </div>
  );
}

function GenresGrid({
  activity,
  genres,
  onLoadMore,
}: {
  activity: ContentActivity;
  genres: GenresListState["genres"];
  onLoadMore: () => void;
}) {
  const t = useTranslations("genres.list");

  return (
    <div className="flex flex-col gap-6">
      <RefreshingRegion isRefreshing={activity.update === "updating-criteria"}>
        <ul className={GENRES_GRID.className}>
          {genres.map((genre) => (
            <li className="flex min-w-0 flex-col" key={genre.key}>
              <GenreCard genre={genre} />
            </li>
          ))}
        </ul>
      </RefreshingRegion>

      <InfiniteScrollFooter
        autoLoad={activity.canLoadMore}
        errorLabel={t("loadMoreError")}
        onLoadMore={onLoadMore}
        retryLabel={t("retry")}
        state={activity.pagination}
      />
    </div>
  );
}

function GenresGridSkeleton({
  loadingAnnouncer,
}: {
  loadingAnnouncer: CollectionLoadingAnnouncer;
}) {
  const t = useTranslations("genres.list");
  const announcesLoading = loadingAnnouncer === "content";

  return (
    <>
      {announcesLoading ? (
        <span className="sr-only" role="status">
          {t("loading")}
        </span>
      ) : null}
      <div aria-busy className={GENRES_GRID.className}>
        {Array.from({ length: GENRES_GRID.skeletonCount }, (_, index) => (
          <div
            className="flex flex-col gap-3.5 rounded-xl border border-border bg-card p-4 shadow-card"
            data-slot="genre-card-skeleton"
            key={index}
          >
            <div className="flex items-start gap-3">
              <Skeleton className="size-10 shrink-0 rounded-full" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-4 w-3/5" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-3 w-2/5" />
              <Skeleton className="h-1.5 w-full rounded-full" />
            </div>
            <div className="flex gap-1.5">
              {Array.from({ length: GENRES_GRID.skeletonCovers }, (_, cover) => (
                <Skeleton className="aspect-[3/4] w-9 rounded-sm" key={cover} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function GenresLibraryEmpty({
  onAddFirstBook,
  onOpenLibrary,
  presence,
  retryButtonRef,
}: {
  onAddFirstBook: () => void;
  onOpenLibrary: () => void;
  presence: LibraryPresence;
  retryButtonRef: Ref<HTMLButtonElement>;
}) {
  const t = useTranslations("genres.states.empty");
  const tBooks = useTranslations("books");

  switch (presence.kind) {
    case "error":
      return <GenresError onRetry={presence.retry} retryButtonRef={retryButtonRef} />;
    case "pending":
      return <GenresGridSkeleton loadingAnnouncer="content" />;
    case "ready": {
      if (presence.total === 0) {
        const entry: EmptyStateEntry = {
          desc: t("noBooksDescription"),
          illu: "empty-genres",
          primary: { icon: "plus", label: tBooks("firstBook.cta") },
          title: t("title"),
        };
        return <EmptyState onPrimary={onAddFirstBook} state={entry} />;
      }
      const entry: EmptyStateEntry = {
        desc: t("description"),
        illu: "empty-genres",
        primary: { icon: "library", label: t("action") },
        title: t("title"),
      };
      return <EmptyState onPrimary={onOpenLibrary} state={entry} />;
    }
    default:
      return assertNever(presence);
  }
}
