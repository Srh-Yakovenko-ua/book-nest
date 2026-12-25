"use client";

import type { CharacterAggregateFactView, Nullable } from "@app/shared";
import type { Ref } from "react";

import { useTranslations } from "next-intl";

import type { EmptyReason, ResolvedContentState } from "@/lib/content-state";
import type { EmptyStateEntry } from "@/lib/empty-states";

import { EmptyState } from "@/components/empty-state";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { assertNever } from "@/lib/assert-never";
import { cn } from "@/lib/utils";

import { CharacterFactCard } from "./character-fact-card";
import { CharacterFactCardSkeleton } from "./character-fact-card-skeleton";
import { CharactersErrorState } from "./characters-error-state";

const FACTS_GRID = {
  className: "grid grid-cols-1 gap-4 @xl:grid-cols-2 @4xl:grid-cols-3",
  skeletonCount: 6,
} as const;

const EMPTY_SCOPE_TITLE_KEYS = {
  book: "empty.bookTitle",
  global: "empty.title",
} as const;

type CharacterFactsContentProps = {
  content: ResolvedContentState;
  facts: CharacterFactsResults;
  hasSearch: boolean;
  items: CharacterAggregateFactView[];
  onClearSearch: () => void;
  onDelete: FactAction;
  onEdit: FactAction;
  onRetry: () => void;
  onShowAllBooks: Nullable<() => void>;
  retryButtonRef: Ref<HTMLButtonElement>;
  scopeKind: keyof typeof EMPTY_SCOPE_TITLE_KEYS;
  totalCount: number | undefined;
};

type CharacterFactsResults = {
  fetchNextPage: () => Promise<unknown>;
  refetch: () => Promise<unknown>;
};

type FactAction = (fact: CharacterAggregateFactView, trigger: Nullable<HTMLElement>) => void;

type FactsEmpty = {
  onPrimary?: () => void;
  state: EmptyStateEntry;
};

export function CharacterFactsContent({
  content,
  facts,
  hasSearch,
  items,
  onClearSearch,
  onDelete,
  onEdit,
  onRetry,
  onShowAllBooks,
  retryButtonRef,
  scopeKind,
  totalCount,
}: CharacterFactsContentProps) {
  const t = useTranslations("characters.facts");
  const tRecovery = useTranslations("characters.page.hub.contextRecovery");
  const { activity, base } = content;
  const scopeEmpty: EmptyStateEntry = {
    desc: t("empty.description"),
    illu: "empty-notes",
    title: t(EMPTY_SCOPE_TITLE_KEYS[scopeKind]),
  };

  function emptyOf(reason: EmptyReason): FactsEmpty {
    switch (reason) {
      case "combined":
      case "filters":
      case "search":
        return {
          onPrimary: onClearSearch,
          state: {
            desc: t("emptySearch.description"),
            illu: "empty-search",
            primary: { icon: "x", label: t("emptySearch.clear") },
            title: t("emptySearch.title"),
          },
        };
      case "contextual":
        return onShowAllBooks === null
          ? { state: scopeEmpty }
          : {
              onPrimary: onShowAllBooks,
              state: {
                ...scopeEmpty,
                primary: { icon: "globe", label: tRecovery("showAllBooks") },
              },
            };
      case "initial":
      case "neutral":
        return { state: scopeEmpty };
      default:
        return assertNever(reason);
    }
  }

  const refetchError = (
    <RefetchErrorBanner
      state={
        activity.refetchFailed
          ? { isRetrying: activity.update === "refreshing", onRetry: () => void facts.refetch() }
          : null
      }
    />
  );

  function statusText(): string {
    switch (base.kind) {
      case "empty":
        return emptyOf(base.reason).state.title;
      case "error":
      case "loading":
      case "restricted":
      case "unavailable":
        return "";
      case "ready":
        return totalCount === undefined ? "" : t("count", { count: totalCount });
      default:
        return assertNever(base);
    }
  }

  function renderView() {
    switch (base.kind) {
      case "empty": {
        const empty = emptyOf(base.reason);
        return (
          <>
            {refetchError}
            <EmptyState onPrimary={empty.onPrimary} place="section" state={empty.state} />
          </>
        );
      }
      case "error":
      case "restricted":
      case "unavailable":
        return (
          <CharactersErrorState
            description={t("error")}
            onRetry={onRetry}
            retryButtonRef={retryButtonRef}
          />
        );
      case "loading":
        return (
          <div className="@container">
            <div className={FACTS_GRID.className}>
              <span className="sr-only">{t("loading")}</span>
              {Array.from({ length: FACTS_GRID.skeletonCount }, (_, index) => (
                <CharacterFactCardSkeleton key={index} />
              ))}
            </div>
          </div>
        );
      case "ready":
        return (
          <div className="flex flex-col gap-4">
            {refetchError}
            <div className="@container">
              <ul className={FACTS_GRID.className}>
                {items.map((fact) => (
                  <li className="flex min-w-0" key={fact.id}>
                    <CharacterFactCard fact={fact} onDelete={onDelete} onEdit={onEdit} />
                  </li>
                ))}
              </ul>
            </div>
            <InfiniteScrollFooter
              allShownLabel={activity.allShown ? t("allShown") : undefined}
              autoLoad={activity.canLoadMore}
              errorLabel={t("loadMoreError")}
              onLoadMore={() => {
                if (activity.canLoadMore) void facts.fetchNextPage();
              }}
              state={activity.pagination}
            />
          </div>
        );
      default:
        return assertNever(base);
    }
  }

  return (
    <>
      <p
        aria-busy={base.kind === "loading"}
        aria-live="polite"
        className={cn(
          "text-sm text-muted-foreground",
          (base.kind !== "ready" || !hasSearch) && "sr-only",
        )}
        role="status"
      >
        {statusText()}
      </p>
      {renderView()}
    </>
  );
}
