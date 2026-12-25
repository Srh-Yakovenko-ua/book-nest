"use client";

import type { BookView } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";

import type { ResolvedContentState } from "@/lib/content-state";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { assertNever } from "@/lib/assert-never";
import { resolveContentState, toContentRequest } from "@/lib/content-state";
import { cn } from "@/lib/utils";

import type { LibraryListParams } from "../model/library-query";

import { useLibraryBooks } from "../api/use-books";
import { booksSharingIdentity } from "../model/book-edition";
import { libraryListParams } from "../model/library-query";
import { useBookEdition } from "../model/use-book-edition";
import {
  BookPickerLoadError,
  BookPickerNotice,
  BookPickerResults,
  BookPickerSelected,
} from "./book-picker";

const SEARCH_DEBOUNCE_MS = 250;
const PAGE_SIZE = 24;
const PICKER_LIST =
  "rounded-lg border border-border md:max-h-[min(18rem,40dvh)] md:overflow-y-auto md:overscroll-contain";

type BookMultiSelectPickerProps = {
  allowSelectLoaded?: boolean;
  baseParams?: Partial<LibraryListParams>;
  maxSelected?: number;
  noOptions: ReactNode;
  onSelectedChange: (books: BookView[]) => void;
  selected: BookView[];
};

type PickerPane = "results" | "selected";

export function BookMultiSelectPicker({
  allowSelectLoaded = true,
  baseParams,
  maxSelected = Number.POSITIVE_INFINITY,
  noOptions,
  onSelectedChange,
  selected,
}: BookMultiSelectPickerProps) {
  const t = useTranslations("books.multiPicker");
  const tPicker = useTranslations("books.singlePicker");
  const tCommon = useTranslations("common");
  const tSearch = useTranslations("common.collection.search");
  const editionOf = useBookEdition();
  const selectedHeadingId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const selectedPaneRef = useRef<HTMLElement>(null);
  const [mobilePane, setMobilePane] = useState<PickerPane>("results");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, SEARCH_DEBOUNCE_MS);
  const query = useLibraryBooks(libraryParams(baseParams, debouncedSearch));

  const loaded = query.data?.pages.flatMap((page) => page.items);
  const results = distinctBooks(loaded ?? []);
  const selectedIds = new Set(selected.map((book) => book.id));
  const selectableResults = results.filter((book) => !selectedIds.has(book.id));
  const knownBooks = distinctBooks([...results, ...selected]);
  const ambiguousIds = booksSharingIdentity(knownBooks);
  const editionById = new Map(
    knownBooks.filter(({ id }) => ambiguousIds.has(id)).map((book) => [book.id, editionOf(book)]),
  );

  const isTyping = search.trim() !== debouncedSearch.trim();
  const isStale = isTyping || query.isPlaceholderData;
  const isSearched = debouncedSearch.trim() !== "";
  const state = resolveContentState({
    base: "unknown",
    criteria: { hasFilters: false, hasSearch: isSearched },
    loadedCount: loaded?.length,
    pageCount: query.data?.pages.length,
    request: toContentRequest(query),
  });
  const { activity } = state;
  const capacityLeft = Math.max(maxSelected - selected.length, 0);
  const isOverCapacity = selectableResults.length > capacityLeft;
  const isEveryLoadedSelected = selectableResults.length === 0;

  function pick(book: BookView) {
    if (isStale || capacityLeft === 0 || selectedIds.has(book.id)) return;
    onSelectedChange([...selected, book]);
  }

  function remove(book: BookView) {
    onSelectedChange(selected.filter((entry) => entry.id !== book.id));
  }

  function selectLoaded() {
    if (isStale || isOverCapacity) return;
    onSelectedChange([...selected, ...selectableResults]);
  }

  function clearSelected() {
    onSelectedChange([]);
    selectedPaneRef.current?.focus();
  }

  function clearSearch() {
    setSearch("");
    searchRef.current?.focus();
  }

  function limitHint(): string {
    if (capacityLeft === 0) return t("limitReached", { limit: maxSelected });
    return t("capacityLeft", { count: capacityLeft });
  }

  function renderResults(): ReactNode {
    if (isLoadFailed(state) && !isTyping) {
      return (
        <BookPickerLoadError message={tPicker("loadError")} onRetry={() => void query.refetch()} />
      );
    }
    if (results.length > 0) {
      return (
        <BookPickerResults
          editionById={editionById}
          isAtLimit={capacityLeft === 0}
          isLocked={isStale}
          onPick={pick}
          onRemove={remove}
          results={results}
          selectedIds={selectedIds}
        />
      );
    }
    if (isStale || state.base.kind === "loading") {
      return <BookPickerNotice>{tPicker("loading")}</BookPickerNotice>;
    }
    if (!isSearched) return <BookPickerNotice>{noOptions}</BookPickerNotice>;
    return (
      <BookPickerNotice>
        <span>{tPicker("noMatch")}</span>
        <Button
          className="max-md:min-h-11"
          onClick={clearSearch}
          size="sm"
          type="button"
          variant="secondary"
        >
          {tSearch("clear")}
        </Button>
      </BookPickerNotice>
    );
  }

  return (
    <div className="flex flex-col gap-3 md:grid md:grid-cols-2 md:gap-4">
      <section
        className={cn("flex min-w-0 flex-col gap-3", mobilePane === "selected" && "max-md:hidden")}
      >
        <h3 className="text-sm font-medium text-ink max-md:sr-only">{t("available")}</h3>
        <div className="relative flex items-center max-md:sticky max-md:top-0 max-md:z-10 max-md:bg-card max-md:py-1">
          <UiIcon
            aria-hidden
            className="pointer-events-none absolute left-3 text-muted-foreground"
            name="search"
            size={18}
          />
          <Input
            aria-label={tPicker("search")}
            autoComplete="off"
            className="h-11 pl-10 md:h-10"
            onChange={(event) => setSearch(event.target.value)}
            placeholder={tPicker("search")}
            ref={searchRef}
            value={search}
          />
        </div>
        {allowSelectLoaded && results.length > 0 ? (
          <Button
            className="h-auto min-h-11 self-start text-left whitespace-normal md:min-h-7"
            disabled={isEveryLoadedSelected || isOverCapacity || isStale}
            onClick={selectLoaded}
            size="sm"
            type="button"
            variant="ghost"
          >
            <UiIcon name="check-check" size={16} />
            {isEveryLoadedSelected
              ? t("allLoadedSelected")
              : t("selectLoaded", { count: selectableResults.length })}
          </Button>
        ) : null}
        {isOverCapacity ? (
          <p className="text-xs text-muted-foreground" role="status">
            {limitHint()}
          </p>
        ) : null}
        {results.length > 0 ? (
          <p className={isStale ? "text-xs text-muted-foreground" : "sr-only"} role="status">
            {isStale ? tCommon("updating") : tPicker("resultsCount", { count: results.length })}
          </p>
        ) : null}
        {activity.refetchFailed && results.length > 0 && !isStale ? (
          <BookPickerLoadError
            message={tCommon("refetchError")}
            onRetry={() => void query.refetch()}
          />
        ) : null}
        <div aria-busy={isStale} className={PICKER_LIST}>
          {renderResults()}
          {activity.pagination === "none" || isStale ? null : (
            <div className="flex flex-col gap-2 px-2 pb-2">
              {activity.pagination === "error" ? (
                <p className="text-center text-xs break-words text-error" role="alert">
                  {tPicker("loadMoreError")}
                </p>
              ) : null}
              <Button
                className="w-full max-md:min-h-11"
                loading={activity.pagination === "loading"}
                onClick={() => {
                  if (activity.canLoadMore) void query.fetchNextPage();
                }}
                size="sm"
                type="button"
                variant="outline"
              >
                {activity.pagination === "error" ? tPicker("retry") : t("loadMore")}
              </Button>
            </div>
          )}
        </div>
      </section>
      <section
        aria-labelledby={selectedHeadingId}
        className={cn(
          "flex min-w-0 flex-col gap-3 outline-none",
          mobilePane === "results" && "max-md:hidden",
        )}
        ref={selectedPaneRef}
        tabIndex={-1}
      >
        <div className="flex min-h-7 items-center justify-between gap-2">
          <h3
            aria-live="polite"
            className="font-sans text-sm font-medium text-ink"
            id={selectedHeadingId}
          >
            {t("selected", { count: selected.length })}
          </h3>
          {selected.length > 0 ? (
            <Button
              className="max-md:min-h-11"
              onClick={clearSelected}
              size="sm"
              type="button"
              variant="ghost"
            >
              {t("clear")}
            </Button>
          ) : null}
        </div>
        <div className={PICKER_LIST}>
          <BookPickerSelected
            books={selected}
            editionById={editionById}
            onLastRemoved={() => selectedPaneRef.current?.focus()}
            onRemove={remove}
          />
        </div>
      </section>
      <div className="sticky bottom-0 bg-card pt-1 md:hidden">
        <Button
          aria-live="polite"
          className="min-h-11 w-full justify-between"
          onClick={() => setMobilePane(mobilePane === "results" ? "selected" : "results")}
          type="button"
          variant="outline"
        >
          {mobilePane === "results"
            ? t("showSelected", { count: selected.length })
            : t("backToResults")}
          <UiIcon
            aria-hidden
            name={mobilePane === "results" ? "chevron-right" : "arrow-left"}
            size={16}
          />
        </Button>
      </div>
    </div>
  );
}

function distinctBooks(books: readonly BookView[]): BookView[] {
  return [...new Map(books.map((book) => [book.id, book])).values()];
}

function isLoadFailed({ activity, base }: ResolvedContentState): boolean {
  switch (base.kind) {
    case "empty":
      return activity.refetchFailed;
    case "error":
    case "restricted":
    case "unavailable":
      return true;
    case "loading":
    case "ready":
      return false;
    default:
      return assertNever(base);
  }
}

function libraryParams(
  baseParams: Partial<LibraryListParams> | undefined,
  search: string,
): LibraryListParams {
  const q = search.trim();
  return libraryListParams({
    pageSize: PAGE_SIZE,
    ...baseParams,
    ...(q === "" ? {} : { q }),
  });
}
