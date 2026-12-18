"use client";

import type { Nullable, TagCatalogListItem } from "@app/shared";
import type { ReactNode } from "react";

import { TAG_QUICK_FILTER_DEFAULT, TagQuickFilterSchema } from "@app/shared";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { CollectionToolbarSkeleton } from "@/components/catalog/collection-toolbar-skeleton";
import { UiIcon } from "@/components/icons";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { TitleLeaf } from "@/components/title-leaf";
import { Button } from "@/components/ui/button";
import { useCreateButtonFocus } from "@/hooks/use-create-button-focus";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { collectionChrome } from "@/lib/collection-chrome";
import { contentResultsStatus } from "@/lib/collection-results";
import { retryFailedQueries, summaryErrorOwner } from "@/lib/content-state";
import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";
import { cn } from "@/lib/utils";

import type { TagMenuFocusReturn } from "../model/tag-menu-focus";

import { useTagsCatalog } from "../api/use-tags-catalog";
import { useTagsFacets } from "../api/use-tags-facets";
import { useTagsSummary } from "../api/use-tags-summary";
import { tagMenuFocusReturn, tagMenuFocusTarget } from "../model/tag-menu-focus";
import { tagsListState } from "../model/tags-list-state";
import { useTagQuery } from "../model/use-tag-query";
import { useTagsSummaryCards } from "../model/use-tags-summary-cards";
import { AddTagDialog } from "./add-tag-dialog";
import { DeleteTagDialog } from "./delete-tag-dialog";
import { EditTagDialog } from "./edit-tag-dialog";
import { TagsCatalog } from "./tags-catalog";
import { TagsOverviewPanel } from "./tags-overview-panel";
import { TagsSidebar } from "./tags-sidebar";
import { TagsSummaryCards } from "./tags-summary";
import { type TagsResults, TagsToolbar } from "./tags-toolbar";

type TagDialog =
  | { kind: "add" }
  | { kind: "closed" }
  | { kind: "delete"; tag: TagCatalogListItem }
  | { kind: "edit"; tag: TagCatalogListItem };

type TagItemDialog = Extract<TagDialog, { tag: TagCatalogListItem }>;

const CLOSED_DIALOG: TagDialog = { kind: "closed" };

export function TagsView() {
  const t = useTranslations("tags");
  const query = useTagQuery();
  const catalog = useTagsCatalog(query.catalogParams);
  const [hasCatalogSettled, setHasCatalogSettled] = useState(false);
  const facets = useTagsFacets(query.facetsParams);
  const summary = useTagsSummary();
  const summaryCards = useTagsSummaryCards(summary.data);
  const summaryStatus = summary.data === undefined ? summary.status : "success";
  const [dialog, setDialog] = useState<TagDialog>(CLOSED_DIALOG);
  const catalogHeadingRef = useRef<HTMLHeadingElement>(null);
  const catalogSectionRef = useRef<HTMLElement>(null);
  const tagFocusReturnRef = useRef<Nullable<TagMenuFocusReturn>>(null);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(catalogHeadingRef);
  const { createButtonRef, focusCreateButtonOnClose } = useCreateButtonFocus();
  const searchInputRef = useRef<Nullable<HTMLInputElement>>(null);
  const [searchResetKey, setSearchResetKey] = useState(0);

  if (!hasCatalogSettled && !catalog.isPending) setHasCatalogSettled(true);

  const listState = tagsListState({
    catalog,
    criteria: {
      filter: query.state.filter,
      hasAdvancedFilters: query.state.type.length > 0 || query.state.color.length > 0,
      hasSearch: query.hasActiveSearch,
    },
    globalCounts:
      summary.data === undefined
        ? undefined
        : {
            totalTagsCount: summary.data.totalTagsCount,
            unusedCount: summary.data.usageDistribution.unused,
          },
  });

  const { activity } = listState.content;
  const hasQuery = query.hasContextualCriteria || query.state.filter !== TAG_QUICK_FILTER_DEFAULT;
  const catalogFailed = listState.catalog.kind === "error";
  const isFirstUse =
    listState.catalog.kind === "empty" && listState.catalog.variant === "first-use";
  const summaryOwner = summaryErrorOwner({
    listFailed: catalogFailed,
    summaryFailed: summary.isLoadingError,
  });
  const chrome = collectionChrome({
    baseTotal: summary.data?.totalTagsCount,
    hasQuery,
    initialError: catalogFailed,
  });
  const showHeaderAction = !isFirstUse;
  const showSummary = chrome.showMetrics && summaryOwner !== "collection";
  const showsToolbarSkeleton =
    !hasCatalogSettled && listState.catalog.kind === "loading" && catalog.data === undefined;
  const showsResultsToolbar =
    !showsToolbarSkeleton && chrome.showTools && !(isFirstUse && !hasQuery);
  const results: TagsResults = {
    counts: catalogFailed
      ? {}
      : {
          baseTotal: summary.data?.totalTagsCount,
          filteredTotal: catalog.data?.pages.at(-1)?.totalCount,
          loadedCount: catalog.data?.pages.reduce((count, page) => count + page.items.length, 0),
        },
    status: contentResultsStatus(listState.content),
  };

  function clearAll() {
    setSearchResetKey((key) => key + 1);
    query.clearAll();
  }

  function closeDialog() {
    setDialog(CLOSED_DIALOG);
  }

  function openTagDialog(next: TagItemDialog) {
    tagFocusReturnRef.current = tagMenuFocusReturn({
      section: catalogSectionRef.current,
      tagId: next.tag.id,
    });
    setDialog(next);
  }

  function markTagDeleted() {
    const focusReturn = tagFocusReturnRef.current;
    if (focusReturn === null) return;
    tagFocusReturnRef.current = { ...focusReturn, outcome: "deleted" };
  }

  function returnFocusFromTagDialog(event: Event) {
    event.preventDefault();
    const focusReturn = tagFocusReturnRef.current;
    tagFocusReturnRef.current = null;
    if (focusReturn === null) return;
    const target =
      tagMenuFocusTarget({ focusReturn, section: catalogSectionRef.current }) ??
      catalogHeadingRef.current;
    target?.focus({ preventScroll: true });
  }

  function loadMore() {
    if (!activity.canLoadMore) return;
    void catalog.fetchNextPage();
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 motion-safe:animate-in motion-safe:duration-500 motion-safe:fill-mode-both motion-safe:fade-in motion-safe:slide-in-from-bottom-1 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-heading text-[clamp(1.875rem,4vw,2.75rem)] leading-tight font-semibold text-ink">
              {t("page.title")}
            </h1>
            <TitleLeaf />
          </div>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground md:text-base">
            {t("page.subtitle")}
          </p>
        </div>
        {showHeaderAction ? (
          <Button
            className="self-start sm:self-auto"
            onClick={() => setDialog({ kind: "add" })}
            ref={createButtonRef}
          >
            <UiIcon name="plus" size={16} />
            {t("page.addTag")}
          </Button>
        ) : null}
      </header>

      {showSummary ? (
        <>
          <RefetchErrorBanner
            className="py-1.5"
            state={
              summary.isRefetchError
                ? { isRetrying: summary.isFetching, onRetry: () => void summary.refetch() }
                : null
            }
          />
          <TagsSummaryCards
            cards={summaryCards}
            onRetry={() => void summary.refetch()}
            status={summaryStatus}
          />

          <TagsOverviewPanel
            cards={summaryCards}
            onRetry={() => void summary.refetch()}
            query={query}
            status={summaryStatus}
            summary={summary.data}
          />
        </>
      ) : null}

      {toolbarSlot()}

      <div className="flex flex-col gap-8 xl:flex-row xl:items-start xl:gap-6">
        <section
          aria-labelledby="tags-catalog-title"
          className={cn("flex min-w-0 flex-1 flex-col gap-4", RETRY_FOCUS_RING.aroundHiddenHeading)}
          ref={catalogSectionRef}
        >
          <h2 className="sr-only" id="tags-catalog-title" ref={catalogHeadingRef} tabIndex={-1}>
            {t("catalog.title")}
          </h2>
          <RefetchErrorBanner
            state={
              activity.refetchFailed
                ? {
                    isRetrying: activity.update === "refreshing",
                    onRetry: () => void catalog.refetch(),
                  }
                : null
            }
          />
          <TagsCatalog
            firstTagButtonRef={showHeaderAction ? null : createButtonRef}
            loadingAnnouncer={showsToolbarSkeleton || showsResultsToolbar ? "toolbar" : "content"}
            onAddTag={() => setDialog({ kind: "add" })}
            onClearAll={() => {
              clearAll();
              searchInputRef.current?.focus();
            }}
            onClearSearch={() => {
              query.clearSearch();
              searchInputRef.current?.focus();
            }}
            onDeleteTag={(tag) => openTagDialog({ kind: "delete", tag })}
            onEditTag={(tag) => openTagDialog({ kind: "edit", tag })}
            onLoadMore={loadMore}
            onRetry={withRetryFocus(() => retryFailedQueries([catalog, summary]))}
            onShowAll={() => query.setFilter("all")}
            retryButtonRef={retryButtonRef}
            state={listState.catalog}
            view={query.state.view}
          />
        </section>
        {chrome.showMetrics ? (
          <TagsSidebar query={query} status={summaryStatus} summary={summary.data} />
        ) : null}
      </div>

      <AddTagDialog
        onCloseAutoFocus={focusCreateButtonOnClose}
        onOpenChange={(open) => setDialog(open ? { kind: "add" } : CLOSED_DIALOG)}
        open={dialog.kind === "add"}
      />
      <EditTagDialog
        onCloseAutoFocus={returnFocusFromTagDialog}
        onOpenChange={closeDialog}
        tag={dialog.kind === "edit" ? dialog.tag : null}
      />
      <DeleteTagDialog
        onCloseAutoFocus={returnFocusFromTagDialog}
        onDeleted={markTagDeleted}
        onOpenChange={closeDialog}
        tag={dialog.kind === "delete" ? dialog.tag : null}
      />
    </div>
  );

  function toolbarSlot(): ReactNode {
    if (showsToolbarSkeleton) {
      return (
        <CollectionToolbarSkeleton
          filters
          quickFilters={TagQuickFilterSchema.options.length}
          results
          search
          sort
          variant="full"
          view
        />
      );
    }
    if (!showsResultsToolbar) return null;
    return (
      <TagsToolbar
        focusFallbackRef={catalogHeadingRef}
        onClearAll={clearAll}
        query={query}
        quickCounts={{ data: facets.data?.quickCounts, isPending: facets.isPending }}
        results={results}
        searchInputRef={searchInputRef}
        searchResetKey={searchResetKey}
      />
    );
  }
}
