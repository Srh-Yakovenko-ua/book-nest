"use client";

import type { CharacterCatalogItemView } from "@app/shared";
import type { Ref } from "react";

import { useTranslations } from "next-intl";
import { useRef } from "react";

import type { UiIconName } from "@/components/icons";
import type { EmptyReason, ResolvedContentState } from "@/lib/content-state";
import type { EmptyStateEntry } from "@/lib/empty-states";

import { EmptyState } from "@/components/empty-state";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { RefreshingRegion } from "@/components/refreshing-region";
import { useLibraryOverview, useLibraryPresence } from "@/features/books";
import { BOOK_CREATE_PATH } from "@/features/books/model/book-create-href";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { useRouter } from "@/i18n/navigation";
import { assertNever } from "@/lib/assert-never";
import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";
import { cn } from "@/lib/utils";

import type { CharactersCatalogState } from "../model/characters-catalog-query";

import { getBookCharactersPath } from "../model/character-routes";
import { CatalogCharacterCard } from "./catalog-character-card";
import { CharacterCardSkeleton } from "./character-card-skeleton";

type CatalogErrorAlertProps = {
  onRetry: () => void;
  retryButtonRef: Ref<HTMLButtonElement>;
};

type CatalogNoResultsReason = Extract<EmptyReason, "combined" | "filters" | "search">;

type CatalogView = CharactersCatalogState["view"];

type CharactersCatalogContentProps = {
  characters: CharacterCatalogItemView[];
  onClearAll: () => void;
  onClearSearch: () => void;
  onLoadMore: () => void;
  onRetry: () => void;
  state: ResolvedContentState;
  view: CatalogView;
};

type EmptyCatalogBodyProps = {
  retryButtonRef: Ref<HTMLButtonElement>;
  view: CatalogView;
  withRetryFocus: (onRetry: () => void) => () => void;
};

type NoResultsProps = Pick<CharactersCatalogContentProps, "onClearAll" | "onClearSearch"> & {
  reason: CatalogNoResultsReason;
};

const SKELETON_COUNT = 8;

const CHARACTERS_ENTRY_HREFS = {
  addFirstBook: BOOK_CREATE_PATH,
  library: "/books",
} as const;

const NO_RESULTS_RECOVERY = {
  combined: { clears: "all", icon: "refresh", labelKey: "contentState.clearAllCriteria" },
  filters: { clears: "all", icon: "refresh", labelKey: "contentState.resetFilters" },
  search: { clears: "search", icon: "x", labelKey: "collection.search.clear" },
} as const satisfies Record<
  CatalogNoResultsReason,
  { clears: "all" | "search"; icon: UiIconName; labelKey: string }
>;

export function CharactersCatalogContent({
  characters,
  onClearAll,
  onClearSearch,
  onLoadMore,
  onRetry,
  state,
  view,
}: CharactersCatalogContentProps) {
  const t = useTranslations("characters.catalog");

  switch (state.base.kind) {
    case "empty":
      return (
        <CatalogEmpty
          onClearAll={onClearAll}
          onClearSearch={onClearSearch}
          reason={state.base.reason}
          view={view}
        />
      );
    case "error":
    case "restricted":
    case "unavailable":
      return <CatalogLoadError onRetry={onRetry} />;
    case "loading":
      return <CatalogSkeleton view={view} />;
    case "ready":
      return (
        <div className="flex flex-col gap-6">
          <RefreshingRegion isRefreshing={state.activity.update === "updating-criteria"}>
            <ul className={catalogListClassName(view)}>
              {characters.map((character) => (
                <li className="min-w-0" key={character.id}>
                  <CatalogCharacterCard character={character} view={view} />
                </li>
              ))}
            </ul>
          </RefreshingRegion>

          <InfiniteScrollFooter
            autoLoad={state.activity.canLoadMore}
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

function CatalogEmpty({
  onClearAll,
  onClearSearch,
  reason,
  view,
}: Pick<CharactersCatalogContentProps, "onClearAll" | "onClearSearch" | "view"> & {
  reason: EmptyReason;
}) {
  switch (reason) {
    case "combined":
    case "filters":
    case "search":
      return <NoResults onClearAll={onClearAll} onClearSearch={onClearSearch} reason={reason} />;
    case "contextual":
    case "initial":
    case "neutral":
      return <EmptyCatalog view={view} />;
    default:
      return assertNever(reason);
  }
}

function CatalogErrorAlert({ onRetry, retryButtonRef }: CatalogErrorAlertProps) {
  const t = useTranslations("characters.states");
  const errorState: EmptyStateEntry = {
    desc: t("errorDescription"),
    illu: "error-generic",
    primary: { icon: "refresh", label: t("retry") },
    title: t("errorTitle"),
  };

  return (
    <div aria-live="assertive" role="alert">
      <EmptyState onPrimary={onRetry} primaryRef={retryButtonRef} state={errorState} />
    </div>
  );
}

function catalogListClassName(view: CatalogView) {
  return cn("grid grid-cols-1 gap-4", view === "grid" && "lg:grid-cols-2");
}

function CatalogLoadError({ onRetry }: { onRetry: () => void }) {
  const regionRef = useRef<HTMLDivElement>(null);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(regionRef);

  return (
    <div className={RETRY_FOCUS_RING.onTarget} ref={regionRef} tabIndex={-1}>
      <CatalogErrorAlert onRetry={withRetryFocus(onRetry)} retryButtonRef={retryButtonRef} />
    </div>
  );
}

function CatalogSkeleton({ view }: { view: CatalogView }) {
  return (
    <div aria-busy className={catalogListClassName(view)}>
      {Array.from({ length: SKELETON_COUNT }, (_unused, index) => (
        <CharacterCardSkeleton key={index} />
      ))}
    </div>
  );
}

function EmptyCatalog({ view }: { view: CatalogView }) {
  const regionRef = useRef<HTMLDivElement>(null);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(regionRef);

  return (
    <div className={RETRY_FOCUS_RING.onTarget} ref={regionRef} tabIndex={-1}>
      <EmptyCatalogBody
        retryButtonRef={retryButtonRef}
        view={view}
        withRetryFocus={withRetryFocus}
      />
    </div>
  );
}

function EmptyCatalogBody({ retryButtonRef, view, withRetryFocus }: EmptyCatalogBodyProps) {
  const t = useTranslations("characters.catalog.empty");
  const tBooks = useTranslations("books");
  const router = useRouter();
  const presence = useLibraryPresence();
  const latestBook = useLibraryOverview("all").data?.recentlyAdded[0];

  switch (presence.kind) {
    case "error":
      return (
        <CatalogErrorAlert
          onRetry={withRetryFocus(presence.retry)}
          retryButtonRef={retryButtonRef}
        />
      );
    case "pending":
      return <CatalogSkeleton view={view} />;
    case "ready": {
      if (presence.total === 0) {
        const noBooksState: EmptyStateEntry = {
          desc: t("noBooksDescription"),
          illu: "empty-characters",
          primary: { icon: "plus", label: tBooks("firstBook.cta") },
          title: t("title"),
        };
        return (
          <EmptyState
            onPrimary={() => router.push(CHARACTERS_ENTRY_HREFS.addFirstBook)}
            state={noBooksState}
          />
        );
      }
      if (latestBook === undefined) {
        const libraryState: EmptyStateEntry = {
          desc: t("description"),
          illu: "empty-characters",
          primary: { icon: "library", label: t("openLibrary") },
          title: t("title"),
        };
        return (
          <EmptyState
            onPrimary={() => router.push(CHARACTERS_ENTRY_HREFS.library)}
            state={libraryState}
          />
        );
      }
      const hasBooksState: EmptyStateEntry = {
        desc: t("description"),
        illu: "empty-characters",
        primary: { icon: "book", label: t("openLatestBook") },
        secondary: { icon: "library", label: t("openLibrary") },
        title: t("title"),
      };
      return (
        <EmptyState
          onPrimary={() => router.push(getBookCharactersPath(latestBook.id))}
          onSecondary={() => router.push(CHARACTERS_ENTRY_HREFS.library)}
          state={hasBooksState}
        />
      );
    }
    default:
      return assertNever(presence);
  }
}

function NoResults({ onClearAll, onClearSearch, reason }: NoResultsProps) {
  const t = useTranslations("characters.catalog.noResults");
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
