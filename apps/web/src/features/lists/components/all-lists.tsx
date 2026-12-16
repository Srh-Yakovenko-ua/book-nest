"use client";

import type { CustomListCard, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";

import { useLibraryPresence } from "@/features/books";
import { useCreateButtonFocus } from "@/hooks/use-create-button-focus";
import { useRouter } from "@/i18n/navigation";
import { collectionResultsStatus } from "@/lib/collection-results";

import { useDeleteList } from "../api/use-delete-list";
import { useLists } from "../api/use-lists";
import { useListsSummary } from "../api/use-lists-summary";
import { useListsQuery } from "../model/use-lists-query";
import { AllListsView } from "./all-lists-view";
import { CreateListDialog } from "./create-list-dialog";
import { DeleteListDialog } from "./delete-list-dialog";
import { EditListDialog } from "./edit-list-dialog";
import { ListsOverviewPanel } from "./lists-overview-panel";
import { ListsSidebar } from "./lists-sidebar";
import { ListsSummaryCards, useListsSummaryCards } from "./lists-summary-cards";
import { ListsToolbar } from "./lists-toolbar";

export function AllLists() {
  const t = useTranslations("lists.manage.toast");
  const tCatalog = useTranslations("lists.catalog");
  const router = useRouter();
  const lists = useListsQuery();
  const listsQuery = useLists(lists.listParams);
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    isLoadingError,
    isPending,
    isPlaceholderData,
    isRefetchError,
    isRefetching,
    refetch,
  } = listsQuery;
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

  const pages = data?.pages ?? [];
  const visibleLists = pages.flatMap((page) => page.items);
  const filteredTotal = pages[0]?.totalCount;
  const attentionCounts = {
    empty: summary.data?.emptyListCount ?? 0,
    no_description: summary.data?.noDescriptionListCount ?? 0,
    stale: summary.data?.staleListCount ?? 0,
  };
  const hasAnyLists = (filteredTotal ?? 0) > 0 || lists.hasActiveCriteria || isPlaceholderData;
  const summaryCards = useListsSummaryCards(summary.data);
  const resultCounts: CollectionResultCounts = isLoadingError
    ? {}
    : {
        baseTotal: summary.data?.totalListCount,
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
        hasActiveFilters={lists.hasActiveFilters}
        hasActiveSearch={lists.hasActiveSearch}
        hasAnyLists={hasAnyLists}
        hasNextPage={hasNextPage}
        isError={isLoadingError}
        isFetchingNextPage={isFetchingNextPage}
        isLoadMoreError={isFetchNextPageError}
        isPending={isPending}
        isRefreshing={isPlaceholderData}
        lists={visibleLists}
        loadMoreErrorLabel={tCatalog("loadMoreError")}
        onClearAll={clearAllFromNoResults}
        onClearSearch={clearSearchFromNoResults}
        onCreateList={() => setCreateOpen(true)}
        onDeleteList={setDeleting}
        onEditList={setEditing}
        onLoadMore={() => void fetchNextPage()}
        onOpenLibrary={hasLibraryBooks ? () => router.push("/books") : null}
        onRetry={() => void refetch()}
        refetchError={
          isRefetchError ? { isRetrying: isRefetching, onRetry: () => void refetch() } : null
        }
        sidebar={
          <ListsSidebar
            activeAttention={lists.state.attention}
            attentionCounts={attentionCounts}
            isLoading={summary.isPending}
            onAttentionSelect={lists.toggleAttention}
          />
        }
        summary={
          <ListsSummaryCards
            cards={summaryCards}
            isError={summary.isLoadingError}
            isLoading={summary.isPending}
            mobileAction={
              <ListsOverviewPanel
                activeAttention={lists.state.attention}
                attentionCounts={attentionCounts}
                isLoading={summary.isPending}
                onAttentionSelect={lists.toggleAttention}
                summaryCards={summaryCards}
              />
            }
            onRetry={() => void summary.refetch()}
          />
        }
        toolbar={
          <ListsToolbar
            onClearAll={clearAll}
            query={lists}
            results={{ counts: resultCounts, status: collectionResultsStatus(listsQuery) }}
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
