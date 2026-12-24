"use client";

import type { Nullable, PaginatedTrash, TrashItemView } from "@app/shared";
import type { ReactNode } from "react";

import { BOOK_RESTORE_LIMITS } from "@app/shared";
import { useTranslations } from "next-intl";
import { useEffect, useEffectEvent, useRef } from "react";

import {
  SelectionProvider,
  usePublishLoaded,
  useSelection,
  useSelectionContext,
} from "@/components/bulk-selection/selection-context";
import {
  SelectionHeader,
  SelectionModeToggle,
} from "@/components/bulk-selection/selection-controls";
import { UiIcon } from "@/components/icons";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { RefreshingRegion } from "@/components/refreshing-region";
import { Skeleton } from "@/components/ui/skeleton";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { assertNever } from "@/lib/assert-never";
import {
  countEvidence,
  resolveContentState,
  retryFailedQueries,
  toContentRequest,
} from "@/lib/content-state";

import { useTrashList, useTrashSummary } from "../api/use-trash";
import { trashItemKey } from "../model/trash-entity";
import { useTrashQuery } from "../model/use-trash-query";
import { useTrashRestore } from "../model/use-trash-restore";
import { TrashBulkRestore } from "./trash-bulk-restore";
import { TrashPagination } from "./trash-pagination";
import { TRASH_RESTORE_SELECTOR, TrashRow, TrashRowsHeader } from "./trash-row";
import { TrashEmpty, TrashFilteredEmpty, TrashLoadError, TrashRowsSkeleton } from "./trash-states";
import { TrashTypeFilter } from "./trash-type-filter";

export function TrashView() {
  return (
    <SelectionProvider cap={BOOK_RESTORE_LIMITS.previewMax} unit="books">
      <TrashContent />
    </SelectionProvider>
  );
}

function overflowPageOf(data: PaginatedTrash | undefined, page: number): Nullable<number> {
  if (data === undefined || data.items.length > 0 || data.totalCount === 0) return null;
  return data.pagesCount < page ? Math.max(1, data.pagesCount) : null;
}

function TrashContent() {
  const t = useTranslations("trash");
  const tMode = useTranslations("common.bulkSelection.mode");
  const { store } = useSelectionContext();
  const mode = useSelection((selection) => selection.mode);
  const isSelectionLocked = useSelection((selection) => selection.isLocked);
  const query = useTrashQuery();
  const list = useTrashList(query.listParams);
  const summary = useTrashSummary();
  const { restore, statusOf } = useTrashRestore({ onGone: deselectRestored });
  const headingRef = useRef<HTMLHeadingElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(headingRef);
  const overflowPage = list.isPlaceholderData ? null : overflowPageOf(list.data, query.page);
  const clampPage = useEffectEvent((page: number) => query.setPage(page));

  useEffect(() => {
    if (overflowPage !== null) clampPage(overflowPage);
  }, [overflowPage]);

  const isBookSelectionAllowed = query.type === null || query.type === "book";
  const books = (list.data?.items ?? []).filter(({ entityType }) => entityType === "book");
  const hasOtherTypes = list.data !== undefined && books.length < list.data.items.length;

  usePublishLoaded({
    isTransitioning: list.data === undefined || list.isPlaceholderData || overflowPage !== null,
    items: books.map(({ deletedAt, id }) => ({ id, version: deletedAt })),
  });

  useEffect(() => {
    if (mode && !isBookSelectionAllowed && !isSelectionLocked) store.exit();
  }, [isBookSelectionAllowed, isSelectionLocked, mode, store]);

  const state = resolveContentState({
    base: countEvidence(summary.data?.totalCount),
    criteria: { hasFilters: query.type !== null, hasSearch: false },
    loadedCount: overflowPage === null ? list.data?.items.length : undefined,
    request: toContentRequest(list),
  });
  const { base } = state;
  const isFirstLoad = base.kind === "loading" && base.reason === "initial";
  const showsToolbar =
    base.kind === "ready" ||
    (base.kind === "loading" && base.reason === "criteria") ||
    (base.kind === "empty" && base.reason !== "initial");

  function deselectRestored({ deletedAt, id }: TrashItemView) {
    if (store.getState().selected.get(id) === deletedAt) store.prune([id]);
  }

  function focusAfterRemoval(index: number) {
    const buttons = Array.from(
      listRef.current?.querySelectorAll<HTMLElement>(TRASH_RESTORE_SELECTOR) ?? [],
    ).filter((button) => button.closest("[inert]") === null);
    (buttons.at(index) ?? headingRef.current)?.focus();
  }

  function showAll() {
    query.setType(null);
    headingRef.current?.focus();
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2 motion-safe:animate-in motion-safe:duration-500 motion-safe:fill-mode-both motion-safe:fade-in">
        <h1
          className="rounded-md font-heading text-3xl leading-tight font-semibold text-ink outline-none focus-visible:ring-3 focus-visible:ring-ring/50 md:text-4xl"
          ref={headingRef}
          tabIndex={-1}
        >
          {t("title")}
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground md:text-base">
          {t("subtitle")}
        </p>
        {summary.data === undefined ? null : (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <UiIcon aria-hidden className="shrink-0" name="info" size={14} />
            {t("retention", { days: summary.data.retentionDays })}
          </p>
        )}
      </header>

      {isFirstLoad ? <Skeleton className="h-8 w-full rounded-lg sm:w-56" /> : null}
      {showsToolbar || mode ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <TrashTypeFilter
            countsByType={summary.data?.countsByType ?? null}
            onChange={query.setType}
            value={query.type}
          />
          <div className="flex items-center justify-between gap-3 sm:justify-end">
            {list.data === undefined ? null : (
              <p className="text-xs text-muted-foreground tabular-nums" role="status">
                {t("resultsCount", { count: list.data.totalCount })}
              </p>
            )}
            {isBookSelectionAllowed ? (
              <SelectionModeToggle enterLabel={tMode("enterBooksTrash")} />
            ) : null}
          </div>
        </div>
      ) : null}

      <SelectionHeader />
      {mode && hasOtherTypes ? (
        <p className="text-sm text-muted-foreground">{tMode("booksOnly")}</p>
      ) : null}

      <RefetchErrorBanner
        state={
          state.activity.refetchFailed
            ? { isRetrying: list.isFetching, onRetry: () => void list.refetch() }
            : null
        }
      />

      {contentSlot()}
      <TrashBulkRestore books={books} />
    </div>
  );

  function contentSlot(): ReactNode {
    switch (base.kind) {
      case "empty":
        return base.reason === "initial" || query.type === null ? (
          <TrashEmpty />
        ) : (
          <TrashFilteredEmpty onShowAll={showAll} type={query.type} />
        );
      case "error":
      case "restricted":
      case "unavailable":
        return (
          <TrashLoadError
            onRetry={withRetryFocus(() => retryFailedQueries([list, summary]))}
            retryButtonRef={retryButtonRef}
          />
        );
      case "loading":
        return <TrashRowsSkeleton />;
      case "ready":
        return readySlot();
      default:
        return assertNever(base);
    }
  }

  function readySlot(): ReactNode {
    const page = list.data;
    if (page === undefined) return null;

    return (
      <div className="flex flex-col gap-4">
        <RefreshingRegion isRefreshing={state.activity.update === "updating-criteria"}>
          <div className="md:overflow-hidden md:rounded-xl md:border md:border-border md:bg-card">
            <TrashRowsHeader isSelecting={mode} />
            <ul
              aria-label={t("resultsHeading")}
              className="flex flex-col gap-3 md:gap-0 md:divide-y md:divide-border"
              ref={listRef}
            >
              {page.items.map((item, index) => (
                <TrashRow
                  isSelecting={mode}
                  item={item}
                  key={trashItemKey(item)}
                  onRemovedWhileFocused={() => focusAfterRemoval(index)}
                  onRestore={() => void restore(item)}
                  onShowParent={query.setType}
                  status={statusOf(item)}
                />
              ))}
            </ul>
          </div>
        </RefreshingRegion>
        <TrashPagination
          onPageChange={query.setPage}
          page={query.page}
          pagesCount={page.pagesCount}
        />
      </div>
    );
  }
}
