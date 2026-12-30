"use client";

import type { CharacterSummaryView } from "@app/shared";

import { useTranslations } from "next-intl";
import { useQueryState } from "nuqs";
import { useRef } from "react";

import type { ResolvedContentState } from "@/lib/content-state";
import type { EmptyStateEntry } from "@/lib/empty-states";

import { CollectionToolbar } from "@/components/catalog/collection-toolbar";
import { DebouncedSearchInput } from "@/components/debounced-search-input";
import { EmptyState } from "@/components/empty-state";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import {
  CharacterCardSkeleton,
  CharactersErrorState,
  CharacterSummaryCard,
} from "@/features/characters";
import { assertNever } from "@/lib/assert-never";
import { collectionChrome } from "@/lib/collection-chrome";
import { resolveContentState, toContentRequest } from "@/lib/content-state";

import { useSeriesCharactersInfinite } from "../api/use-series-characters-infinite";
import { SERIES_CHARACTERS_QUERY, toSeriesCastParams } from "../model/series-characters-query";

const CAST_GRID = {
  className: "grid grid-cols-1 gap-4 @2xl/cast:grid-cols-2",
  skeletonCount: 6,
} as const;

type SeriesCastContentProps = {
  cast: SeriesCastQuery;
  content: ResolvedContentState;
  hasSearch: boolean;
  items: CharacterSummaryView[];
  onClearSearch: () => void;
};

type SeriesCastListProps = {
  contextBookId: string;
  seriesId: string;
};

type SeriesCastQuery = ReturnType<typeof useSeriesCharactersInfinite>;

export function SeriesCastList({ contextBookId, seriesId }: SeriesCastListProps) {
  const t = useTranslations("series.details.characters.cast");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useQueryState(
    SERIES_CHARACTERS_QUERY.search.urlKey,
    SERIES_CHARACTERS_QUERY.search.parser,
  );
  const cast = useSeriesCharactersInfinite({
    params: toSeriesCastParams({ contextBookId, search }),
    seriesId,
  });

  const items = cast.data?.pages.flatMap((page) => page.items) ?? [];
  const hasSearch = search.trim().length > 0;
  const content = resolveContentState({
    base: "unknown",
    criteria: { hasFilters: false, hasSearch },
    loadedCount: cast.data === undefined ? undefined : items.length,
    pageCount: cast.data?.pages.length,
    request: toContentRequest(cast),
    visibility: "partially-hidden",
  });
  const chrome = collectionChrome({
    baseTotal: !hasSearch && content.base.kind === "empty" ? 0 : undefined,
    hasQuery: hasSearch,
    initialError: content.base.kind === "error",
  });

  function clearSearch() {
    void setSearch(null);
    searchInputRef.current?.focus();
  }

  return (
    <div className="@container/cast flex flex-col gap-5">
      {chrome.showTools ? (
        <CollectionToolbar
          search={
            <DebouncedSearchInput
              clearLabel={t("searchClear")}
              inputRef={searchInputRef}
              label={t("searchLabel")}
              onClear={() => void setSearch(null)}
              onSearch={(value) => void setSearch(value)}
              placeholder={t("searchPlaceholder")}
              size="collection"
              value={search}
            />
          }
          variant="detail"
        />
      ) : null}
      <SeriesCastContent
        cast={cast}
        content={content}
        hasSearch={hasSearch}
        items={items}
        onClearSearch={clearSearch}
      />
    </div>
  );
}

function SeriesCastContent({
  cast,
  content,
  hasSearch,
  items,
  onClearSearch,
}: SeriesCastContentProps) {
  const t = useTranslations("series.details.characters.cast");
  const tStates = useTranslations("characters.states");
  const { activity, base } = content;
  const noResults: EmptyStateEntry = {
    desc: t("noResults.description"),
    illu: "empty-search",
    primary: { icon: "x", label: t("noResults.clear") },
    title: t("noResults.title"),
  };
  const readingScopeEmpty: EmptyStateEntry = {
    desc: t("empty.description"),
    illu: "empty-characters",
    title: t("empty.title"),
  };

  const refetchError = (
    <RefetchErrorBanner
      state={
        activity.refetchFailed
          ? { isRetrying: activity.update === "refreshing", onRetry: () => void cast.refetch() }
          : null
      }
    />
  );

  switch (base.kind) {
    case "empty":
      return (
        <div className="flex flex-col gap-4">
          {refetchError}
          {hasSearch ? (
            <EmptyState onPrimary={onClearSearch} place="section" state={noResults} />
          ) : (
            <EmptyState place="section" state={readingScopeEmpty} />
          )}
        </div>
      );
    case "error":
    case "restricted":
    case "unavailable":
      return (
        <CharactersErrorState isRetrying={cast.isFetching} onRetry={() => void cast.refetch()} />
      );
    case "loading":
      return (
        <div aria-busy className={CAST_GRID.className} role="status">
          <span className="sr-only">{tStates("loading")}</span>
          {Array.from({ length: CAST_GRID.skeletonCount }, (_, index) => (
            <CharacterCardSkeleton key={index} />
          ))}
        </div>
      );
    case "ready":
      return (
        <div className="flex flex-col gap-6">
          {refetchError}
          <ul className={CAST_GRID.className}>
            {items.map((character) => (
              <li className="flex" key={character.characterId}>
                <CharacterSummaryCard character={character} />
              </li>
            ))}
          </ul>

          <InfiniteScrollFooter
            autoLoad={activity.canLoadMore}
            errorLabel={tStates("loadMoreError")}
            onLoadMore={() => {
              if (activity.canLoadMore) void cast.fetchNextPage();
            }}
            state={activity.pagination}
          />
        </div>
      );
    default:
      return assertNever(base);
  }
}
