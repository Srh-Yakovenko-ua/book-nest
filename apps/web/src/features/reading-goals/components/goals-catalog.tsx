"use client";

import type { Nullable, ReadingGoalResult } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";

import { useRouter } from "@/i18n/navigation";
import { collectionChrome } from "@/lib/collection-chrome";
import { contentResultsStatus } from "@/lib/collection-results";
import {
  presenceEvidence,
  resolveContentState,
  retryFailedQueries,
  summaryErrorOwner,
  toContentRequest,
} from "@/lib/content-state";

import type { GoalListChoice, GoalListTarget } from "../model/goal-list-choice";

import { useGoalsCatalog } from "../api/use-goals-catalog";
import { useGoalsOverview } from "../api/use-goals-overview";
import { useGoalsPresence } from "../api/use-goals-presence";
import { toGoalDetailHref } from "../model/goal-catalog-href";
import { resolveGoalsCatalogContent } from "../model/goals-catalog-content";
import { useGoalsQuery } from "../model/use-goals-query";
import { GoalFormDialog } from "./goal-form-dialog";
import { GoalListPicker } from "./goal-list-picker";
import { GoalsCatalogView } from "./goals-catalog-view";
import { GoalsOverview } from "./goals-overview";
import { type GoalsResults, GoalsToolbar } from "./goals-toolbar";

type GoalCreationFlow =
  | { kind: "closed" }
  | { kind: "creating"; list: GoalListTarget; previousOutcome: Nullable<ReadingGoalResult> }
  | { kind: "picking"; returnListId: Nullable<string> };

export function GoalsCatalog() {
  const tToast = useTranslations("goals.toast");
  const router = useRouter();
  const goalsQuery = useGoalsQuery();
  const catalog = useGoalsCatalog(goalsQuery.listParams);
  const goalsPresence = useGoalsPresence();
  const overview = useGoalsOverview();
  const [flow, setFlow] = useState<GoalCreationFlow>({ kind: "closed" });
  const [pickerSearch, setPickerSearch] = useState("");
  const createButtonRef = useRef<HTMLButtonElement>(null);

  const goals = catalog.data?.pages.flatMap((page) => page.items) ?? [];
  const loadedCount = catalog.data === undefined ? undefined : goals.length;
  const hasStatus = goalsQuery.state.status !== null;
  const listState = resolveContentState({
    base: presenceEvidence(goalsPresence),
    criteria: { hasFilters: hasStatus, hasSearch: false },
    loadedCount,
    pageCount: catalog.data?.pages.length,
    request: toContentRequest(catalog),
  });
  const listFailed = listState.base.kind === "error";
  const isBaseEmpty = listState.base.kind === "empty" && listState.base.reason === "initial";
  const chrome = collectionChrome({
    baseTotal: isBaseEmpty ? 0 : undefined,
    hasQuery: hasStatus,
    initialError: listFailed,
  });
  const summaryOwner = summaryErrorOwner({ listFailed, summaryFailed: overview.isLoadingError });
  const goalsResults: GoalsResults = {
    counts: goalsResultCounts({
      hasNextPage: catalog.hasNextPage,
      isPlaceholderData: catalog.isPlaceholderData,
      loadedCount,
    }),
    status: contentResultsStatus(listState),
  };

  const content = resolveGoalsCatalogContent({
    goals,
    presence: goalsPresence,
    state: listState,
    status: goalsQuery.state.status,
  });

  function loadNextPage() {
    if (listState.activity.canLoadMore) void catalog.fetchNextPage();
  }

  function retryCatalog() {
    if (summaryOwner === "collection") {
      retryFailedQueries([catalog, overview]);
      return;
    }
    void catalog.refetch();
  }

  function closeFlowWhenDismissed(open: boolean) {
    if (open) return;
    setFlow({ kind: "closed" });
  }

  function startPicking() {
    setPickerSearch("");
    setFlow({ kind: "picking", returnListId: null });
  }

  function continueWith(choice: GoalListChoice) {
    if (choice.kind === "active") {
      setFlow({ kind: "closed" });
      toast.info(tToast("activeExists"));
      router.push(toGoalDetailHref({ catalog: goalsQuery.state, goalId: choice.goalId }));
      return;
    }
    setFlow({ kind: "creating", list: choice.list, previousOutcome: choice.previousOutcome });
  }

  return (
    <>
      <GoalsCatalogView
        content={content}
        createButtonRef={createButtonRef}
        onClearStatus={() => goalsQuery.setStatus(null)}
        onCreate={startPicking}
        onLoadMore={loadNextPage}
        onRetry={retryCatalog}
        overview={
          chrome.showMetrics && summaryOwner !== "collection" ? (
            <GoalsOverview overview={overview} />
          ) : null
        }
        refetchError={
          listState.activity.refetchFailed
            ? {
                isRetrying: listState.activity.update === "refreshing",
                onRetry: () => void catalog.refetch(),
              }
            : null
        }
        toolbar={
          chrome.showTools ? (
            <GoalsToolbar
              onSortChange={goalsQuery.setSort}
              onStatusChange={goalsQuery.setStatus}
              onViewChange={goalsQuery.setView}
              results={goalsResults}
              state={goalsQuery.state}
            />
          ) : null
        }
        view={goalsQuery.state.view}
      />

      <GoalListPicker
        onChoose={continueWith}
        onOpenChange={closeFlowWhenDismissed}
        onSearchChange={setPickerSearch}
        open={flow.kind === "picking"}
        openerRef={createButtonRef}
        returnListId={flow.kind === "picking" ? flow.returnListId : null}
        search={pickerSearch}
      />

      {flow.kind === "creating" ? (
        <GoalFormDialog
          bookCount={flow.list.bookCount}
          listName={flow.list.name}
          mode={{ kind: "create", listId: flow.list.id, previousOutcome: flow.previousOutcome }}
          onChangeList={() => setFlow({ kind: "picking", returnListId: flow.list.id })}
          onCreated={(goal) =>
            router.push(toGoalDetailHref({ catalog: goalsQuery.state, goalId: goal.id }))
          }
          onOpenChange={closeFlowWhenDismissed}
          open
          openerRef={createButtonRef}
        />
      ) : null}
    </>
  );
}

function goalsResultCounts({
  hasNextPage,
  isPlaceholderData,
  loadedCount,
}: {
  hasNextPage: boolean;
  isPlaceholderData: boolean;
  loadedCount: number | undefined;
}): CollectionResultCounts {
  if (loadedCount === undefined) return {};
  if (isPlaceholderData || hasNextPage) return { loadedCount };
  return { filteredTotal: loadedCount, loadedCount };
}
