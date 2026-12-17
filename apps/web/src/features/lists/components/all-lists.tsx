"use client";

import type { CustomListCard, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";

import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { useLibraryPresence } from "@/features/books";
import { useCreateButtonFocus } from "@/hooks/use-create-button-focus";
import { useRouter } from "@/i18n/navigation";
import { collectionChrome } from "@/lib/collection-chrome";
import { contentResultsStatus } from "@/lib/collection-results";
import {
  countEvidence,
  resolveContentState,
  retryFailedQueries,
  summaryErrorOwner,
  toContentRequest,
} from "@/lib/content-state";

import { useDeleteList } from "../api/use-delete-list";
import { useLists } from "../api/use-lists";
import { useListsSummary } from "../api/use-lists-summary";
import { useListsQuery } from "../model/use-lists-query";
import { AllListsView } from "./all-lists-view";
import { CreateListDialog } from "./create-list-dialog";
import { DeleteListDialog } from "./delete-list-dialog";
import { EditListDialog } from "./edit-list-dialog";
import { ListsOverviewPanel } from "./lists-overview-panel";
import { ListsAttentionBlock, ListsSidebar } from "./lists-sidebar";
import { ListsSummaryCards, useListsSummaryCards } from "./lists-summary-cards";
import { ListsToolbar } from "./lists-toolbar";

export function AllLists() {
  const t = useTranslations("lists.manage.toast");
  const tCatalog = useTranslations("lists.catalog");
  const router = useRouter();
  const lists = useListsQuery();
  const listsQuery = useLists(lists.listParams);
  const { data, fetchNextPage, refetch } = listsQuery;
  const summary = useListsSummary();
  const libraryPresence = useLibraryPresence();
  const hasLibraryBooks = libraryPresence.kind === "ready" && libraryPresence.total > 0;

  const [createOpen, setCreateOpen] = useState(false);
  const { createButtonRef, focusCreateButtonOnClose } = useCreateButtonFocus();
  const [editing, setEditing] = useState<Nullable<CustomListCard>>(null);
  const [deleting, setDeleting] = useState<Nullable<CustomListCard>>(null);
  const [searchResetKey, setSearchResetKey] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const deleteList = useDeleteList(deleting?.id ?? "");

  const summaryData = summary.data;
  const pages = data?.pages ?? [];
  const visibleLists = pages.flatMap((page) => page.items);
  const filteredTotal = pages[0]?.totalCount;
  const attentionCounts =
    summaryData === undefined
      ? undefined
      : {
          empty: summaryData.emptyListCount,
          no_description: summaryData.noDescriptionListCount,
          stale: summaryData.staleListCount,
        };
  const listState = resolveContentState({
    base: countEvidence(summaryData?.totalListCount),
    criteria: { hasFilters: lists.hasActiveFilters, hasSearch: lists.hasActiveSearch },
    loadedCount: data === undefined ? undefined : visibleLists.length,
    pageCount: data?.pages.length,
    request: toContentRequest(listsQuery),
  });
  const listFailed = listState.base.kind === "error";
  const summaryOwner = summaryErrorOwner({
    listFailed,
    summaryFailed: summary.isLoadingError,
  });
  const listsChrome = collectionChrome({
    baseTotal: summaryData?.totalListCount,
    hasQuery: lists.hasActiveCriteria,
    initialError: listFailed,
  });
  const summaryCards = useListsSummaryCards(summaryData);
  const resultCounts: CollectionResultCounts = listFailed
    ? {}
    : {
        baseTotal: summaryData?.totalListCount,
        filteredTotal,
        loadedCount: visibleLists.length,
      };

  function clearAll() {
    setSearchResetKey((key) => key + 1);
    lists.clearAll();
  }

  function clearAllFromNoResults() {
    clearAll();
    searchInputRef.current?.focus();
  }

  function clearSearchFromNoResults() {
    lists.setSearch("");
    searchInputRef.current?.focus();
  }

  function confirmDelete() {
    deleteList.mutate(undefined, {
      onError: () => toast.error(t("error")),
      onSuccess: () => {
        toast.success(t("deleted"));
        setDeleting(null);
      },
    });
  }

  return (
    <>
      <AllListsView
        allShownLabel={tCatalog("allShown")}
        createButtonRef={createButtonRef}
        lists={visibleLists}
        listState={listState}
        loadMoreErrorLabel={tCatalog("loadMoreError")}
        onClearAll={clearAllFromNoResults}
        onClearSearch={clearSearchFromNoResults}
        onCreateList={() => setCreateOpen(true)}
        onDeleteList={setDeleting}
        onEditList={setEditing}
        onLoadMore={() => {
          if (listState.activity.canLoadMore) void fetchNextPage();
        }}
        onOpenLibrary={hasLibraryBooks ? () => router.push("/books") : null}
        onRetry={() => retryFailedQueries([listsQuery, summary])}
        refetchError={
          listState.activity.refetchFailed
            ? {
                isRetrying: listState.activity.update === "refreshing",
                onRetry: () => void refetch(),
              }
            : null
        }
        showMetrics={listsChrome.showMetrics}
        showTools={listsChrome.showTools}
        sidebar={
          <ListsSidebar>
            {summaryOwner === "none" ? (
              <ListsAttentionBlock
                activeAttention={lists.state.attention}
                attentionCounts={attentionCounts}
                onAttentionSelect={lists.toggleAttention}
              />
            ) : null}
          </ListsSidebar>
        }
        summary={
          summaryOwner === "collection" ? null : (
            <div className="flex flex-col gap-3">
              <RefetchErrorBanner
                className="py-1.5"
                state={
                  summary.isRefetchError
                    ? { isRetrying: summary.isFetching, onRetry: () => void summary.refetch() }
                    : null
                }
              />
              <ListsSummaryCards
                cards={summaryCards}
                isError={summaryOwner === "summary"}
                isLoading={summary.isPending}
                mobileAction={
                  <ListsOverviewPanel
                    activeAttention={lists.state.attention}
                    attentionCounts={attentionCounts}
                    onAttentionSelect={lists.toggleAttention}
                    summaryCards={summaryCards}
                  />
                }
                onRetry={() => void summary.refetch()}
              />
            </div>
          )
        }
        toolbar={
          <ListsToolbar
            onClearAll={clearAll}
            query={lists}
            results={{ counts: resultCounts, status: contentResultsStatus(listState) }}
            searchInputRef={searchInputRef}
            searchResetKey={searchResetKey}
          />
        }
        view={lists.state.view}
      />

      <CreateListDialog
        onCloseAutoFocus={focusCreateButtonOnClose}
        onOpenChange={setCreateOpen}
        open={createOpen}
      />

      {editing === null ? null : (
        <EditListDialog
          list={editing}
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
          open
        />
      )}

      <DeleteListDialog
        isDeleting={deleteList.isPending}
        onConfirm={confirmDelete}
        onOpenChange={(open) => {
          if (deleteList.isPending) return;
          if (!open) setDeleting(null);
        }}
        open={deleting !== null}
      />
    </>
  );
}
