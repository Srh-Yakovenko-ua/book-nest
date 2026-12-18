"use client";

import type { BookCharacterRosterItem, BookView, Nullable } from "@app/shared";
import type { ReactNode, RefObject } from "react";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";
import type { RefetchErrorState } from "@/components/refetch-error-banner";
import type { CollectionLoadingAnnouncer } from "@/lib/collection-results";
import type { EmptyReason, ResolvedContentState } from "@/lib/content-state";

import { CollectionToolbarSkeleton } from "@/components/catalog/collection-toolbar-skeleton";
import { DetailSectionHeader } from "@/components/detail-section-header";
import { UiIcon } from "@/components/icons";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { RefreshingRegion } from "@/components/refreshing-region";
import { Button } from "@/components/ui/button";
import { focusedElement } from "@/features/character-relationships";
import { useRouter } from "@/i18n/navigation";
import { assertNever } from "@/lib/assert-never";
import { contentResultsStatus } from "@/lib/collection-results";
import { countEvidence, resolveContentState, toContentRequest } from "@/lib/content-state";

import type { RosterToolbar } from "../model/characters-roster-toolbar";
import type { NoResultsReset } from "../model/use-no-results-reset-action";

import { useBookCharacterSummary } from "../api/use-book-character-summary";
import { useBookCharactersInfinite } from "../api/use-book-characters-infinite";
import { useUnlinkCharacter } from "../api/use-unlink-character";
import { getCharacterDetailsPath } from "../model/character-routes";
import {
  CHARACTERS_ROSTER_FILTERS,
  rosterDisplayName,
  toCharacterBookContext,
  toRosterVisibility,
} from "../model/characters-roster-query";
import { rosterToolbarOf } from "../model/characters-roster-toolbar";
import { useCharactersRosterQuery } from "../model/use-characters-roster-query";
import { CharacterCard } from "./character-card";
import { CharacterCommandPalette } from "./character-command-palette";
import { CharactersEmptyState, CharactersNoResults } from "./characters-empty-state";
import { CharactersErrorState } from "./characters-error-state";
import { CHARACTERS_ROSTER_GRID, CharactersRosterSkeleton } from "./characters-roster-skeleton";
import { CharactersToolbar } from "./characters-toolbar";
import { UnlinkCharacterDialog } from "./unlink-character-dialog";

type BookCharactersTabProps = {
  addButtonRef: RefObject<Nullable<HTMLButtonElement>>;
  book: BookView;
  countError: Nullable<RefetchErrorState>;
  onAdd: () => void;
};

type RosterEmptyProps = Pick<
  RosterListProps,
  "addButtonRef" | "hasActiveCriteria" | "noResultsReset" | "onAdd"
> & {
  reason: EmptyReason;
};

type RosterListProps = {
  addButtonRef: RefObject<Nullable<HTMLButtonElement>>;
  bookId: string;
  hasActiveCriteria: boolean;
  items: BookCharacterRosterItem[];
  loadingAnnouncer: CollectionLoadingAnnouncer;
  noResultsReset: NoResultsReset;
  onAdd: () => void;
  onLoadMore: () => void;
  onRetry: () => void;
  onUnlink: (target: UnlinkRequest, trigger: Nullable<HTMLElement>) => void;
  state: ResolvedContentState;
};

type UnlinkRequest = {
  characterId: string;
  name: string;
};

type UnlinkTarget = UnlinkRequest & {
  open: boolean;
};

export function BookCharactersTab({
  addButtonRef,
  book,
  countError,
  onAdd,
}: BookCharactersTabProps) {
  const bookId = book.id;
  const tCharacters = useTranslations("characters");
  const tToolbar = useTranslations("characters.toolbar");
  const tToast = useTranslations("characters.toast");
  const t = useTranslations("characters.states");

  const bookContext = toCharacterBookContext(book);
  const roster = useCharactersRosterQuery(bookContext);
  const characters = useBookCharactersInfinite(bookId, roster.listParams);
  const summary = useBookCharacterSummary(bookId, bookContext);
  const unlinkCharacter = useUnlinkCharacter();
  const router = useRouter();

  const [unlinkTarget, setUnlinkTarget] = useState<Nullable<UnlinkTarget>>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [searchResetKey, setSearchResetKey] = useState(0);
  const headingId = useId();
  const rosterStartRef = useRef<HTMLElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const unlinkInFlightRef = useRef(false);
  const rosterCriteriaKey = JSON.stringify(roster.listParams);
  const previousCriteriaKey = useRef(rosterCriteriaKey);
  const previousIsEmptyBook = useRef<Nullable<boolean>>(null);
  const unlinkTriggerRef = useRef<Nullable<HTMLElement>>(null);

  const rosterItems = (characters.data?.pages ?? []).flatMap((page) => page.items);
  const hasLoadedRoster = characters.data !== undefined;
  const baseTotal = summary.data?.totalVisibleCharacters;
  const state = resolveContentState({
    base: countEvidence(baseTotal),
    criteria: { hasFilters: roster.hasActiveFilters, hasSearch: roster.hasActiveSearch },
    loadedCount: hasLoadedRoster ? rosterItems.length : undefined,
    pageCount: characters.data?.pages.length,
    request: toContentRequest(characters),
    visibility: toRosterVisibility(bookContext),
  });
  const hasRosterError = state.base.kind === "error";
  const isRosterSettled =
    (state.base.kind === "empty" || state.base.kind === "ready") &&
    state.activity.update !== "updating-criteria";
  const isEmptyBook = state.base.kind === "empty" && !roster.hasActiveCriteria;
  const isAddInEmptyState =
    state.base.kind === "empty" && (state.base.reason === "initial" || !roster.hasActiveCriteria);
  const toolbar = rosterToolbarOf({
    baseTotal,
    hasActiveCriteria: roster.hasActiveCriteria,
    state,
  });
  const showsHeaderAdd = hasRosterError || (toolbar === "ready" && !isAddInEmptyState);
  const resultCounts: CollectionResultCounts = hasRosterError
    ? {}
    : {
        baseTotal,
        filteredTotal: characters.data?.pages[0]?.totalCount,
        loadedCount: hasLoadedRoster ? rosterItems.length : undefined,
      };
  const rosterRefetchError: Nullable<RefetchErrorState> = state.activity.refetchFailed
    ? {
        isRetrying: state.activity.update === "refreshing",
        onRetry: () => void characters.refetch(),
      }
    : null;

  useEffect(() => {
    if (!isRosterSettled) return;
    const wasEmptyBook = previousIsEmptyBook.current;
    previousIsEmptyBook.current = isEmptyBook;
    const hasFlipped = wasEmptyBook !== null && wasEmptyBook !== isEmptyBook;
    if (!hasFlipped || focusedElement() !== null) return;
    addButtonRef.current?.focus({ preventScroll: true });
  }, [addButtonRef, isEmptyBook, isRosterSettled]);

  useEffect(() => {
    if (previousCriteriaKey.current === rosterCriteriaKey) return;
    previousCriteriaKey.current = rosterCriteriaKey;
    const rosterStart = rosterStartRef.current;
    if (rosterStart !== null && rosterStart.getBoundingClientRect().top < 0) {
      rosterStart.scrollIntoView({ block: "start" });
    }
  }, [rosterCriteriaKey]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setPaletteOpen((current) => !current);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function clearAllCriteria() {
    setSearchResetKey((key) => key + 1);
    roster.clearSearchAndFilters();
  }

  function resetFromNoResults() {
    if (roster.hasActiveFilters) {
      clearAllCriteria();
    } else {
      roster.clearSearch();
    }
    searchInputRef.current?.focus();
  }

  function openDetails(characterId: string) {
    router.push(getCharacterDetailsPath({ bookId, characterId, tab: "books" }));
  }

  function retryRoster() {
    void characters.refetch();
    if (summary.isLoadingError) void summary.refetch();
  }

  function loadMoreRoster() {
    if (state.activity.canLoadMore) void characters.fetchNextPage();
  }

  function requestUnlink(request: UnlinkRequest, trigger: Nullable<HTMLElement>) {
    unlinkTriggerRef.current = trigger;
    setUnlinkTarget({ ...request, open: true });
  }

  function closeUnlink() {
    setUnlinkTarget((current) => (current === null ? null : { ...current, open: false }));
  }

  function returnFocusAfterUnlink(event: Event) {
    const trigger = unlinkTriggerRef.current;
    const target = trigger?.isConnected ? trigger : addButtonRef.current;
    if (target === null || !target.isConnected) return;
    event.preventDefault();
    target.focus();
  }

  function confirmUnlink() {
    if (unlinkTarget === null || unlinkInFlightRef.current) return;
    unlinkInFlightRef.current = true;
    unlinkCharacter.mutate(
      { bookId, characterId: unlinkTarget.characterId },
      {
        onError: () => toast.error(tToast("unlinkError")),
        onSettled: () => {
          unlinkInFlightRef.current = false;
        },
        onSuccess: () => {
          toast.success(tToast("unlinked"));
          unlinkTriggerRef.current = null;
          closeUnlink();
        },
      },
    );
  }

  return (
    <section
      aria-labelledby={headingId}
      className="@container/roster flex scroll-mt-4 flex-col gap-5"
      ref={rosterStartRef}
    >
      <DetailSectionHeader
        actions={
          showsHeaderAdd ? (
            <Button onClick={onAdd} ref={addButtonRef}>
              <UiIcon name="plus" size={16} />
              {tToolbar("add")}
            </Button>
          ) : null
        }
        id={headingId}
        title={tCharacters("tab")}
      />

      <RefetchErrorBanner message={t("countError")} state={hasLoadedRoster ? countError : null} />

      <RosterToolbarSlot
        toolbar={
          <CharactersToolbar
            onClearAll={clearAllCriteria}
            results={{ counts: resultCounts, status: contentResultsStatus(state) }}
            roster={roster}
            searchInputRef={searchInputRef}
            searchResetKey={searchResetKey}
            summary={summary.data}
            summaryPending={summary.isPending}
          />
        }
        value={toolbar}
      />

      <RefetchErrorBanner state={rosterRefetchError} />

      <RosterList
        addButtonRef={addButtonRef}
        bookId={bookId}
        hasActiveCriteria={roster.hasActiveCriteria}
        items={rosterItems}
        loadingAnnouncer={toolbar === "hidden" ? "content" : "toolbar"}
        noResultsReset={{
          kind: roster.hasActiveFilters ? "all" : "search",
          onReset: resetFromNoResults,
        }}
        onAdd={onAdd}
        onLoadMore={loadMoreRoster}
        onRetry={retryRoster}
        onUnlink={requestUnlink}
        state={state}
      />

      {unlinkTarget === null ? null : (
        <UnlinkCharacterDialog
          isUnlinking={unlinkCharacter.isPending}
          names={{ book: book.title, character: unlinkTarget.name }}
          onCloseAutoFocus={returnFocusAfterUnlink}
          onConfirm={confirmUnlink}
          onOpenChange={(open) => {
            if (!open) closeUnlink();
          }}
          open={unlinkTarget.open}
          scope={{ bookId, characterId: unlinkTarget.characterId }}
        />
      )}

      <CharacterCommandPalette
        bookContext={bookContext}
        bookId={bookId}
        onOpenChange={setPaletteOpen}
        onSelect={openDetails}
        open={paletteOpen}
      />
    </section>
  );
}

function RosterEmpty({
  addButtonRef,
  hasActiveCriteria,
  noResultsReset,
  onAdd,
  reason,
}: RosterEmptyProps) {
  switch (reason) {
    case "combined":
    case "filters":
    case "search":
      return <CharactersNoResults reset={noResultsReset} />;
    case "contextual":
    case "neutral":
      return hasActiveCriteria ? (
        <CharactersNoResults reset={noResultsReset} />
      ) : (
        <CharactersEmptyState addRef={addButtonRef} onAdd={onAdd} reach="readingScope" />
      );
    case "initial":
      return <CharactersEmptyState addRef={addButtonRef} onAdd={onAdd} reach="book" />;
    default:
      return assertNever(reason);
  }
}

function RosterList({
  addButtonRef,
  bookId,
  hasActiveCriteria,
  items,
  loadingAnnouncer,
  noResultsReset,
  onAdd,
  onLoadMore,
  onRetry,
  onUnlink,
  state,
}: RosterListProps) {
  const t = useTranslations("characters.states");

  switch (state.base.kind) {
    case "empty":
      return (
        <RosterEmpty
          addButtonRef={addButtonRef}
          hasActiveCriteria={hasActiveCriteria}
          noResultsReset={noResultsReset}
          onAdd={onAdd}
          reason={state.base.reason}
        />
      );
    case "error":
    case "restricted":
    case "unavailable":
      return <CharactersErrorState onRetry={onRetry} />;
    case "loading":
      return <CharactersRosterSkeleton loadingAnnouncer={loadingAnnouncer} />;
    case "ready":
      return (
        <div className="flex flex-col gap-6">
          <RefreshingRegion isRefreshing={state.activity.update === "updating-criteria"}>
            <ul className={CHARACTERS_ROSTER_GRID}>
              {items.map((character) => (
                <li className="flex" key={character.id}>
                  <CharacterCard
                    bookId={bookId}
                    character={character}
                    onUnlink={(trigger) =>
                      onUnlink(
                        { characterId: character.characterId, name: rosterDisplayName(character) },
                        trigger,
                      )
                    }
                  />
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

function RosterToolbarSlot({ toolbar, value }: { toolbar: ReactNode; value: RosterToolbar }) {
  switch (value) {
    case "hidden":
      return null;
    case "loading":
      return (
        <CollectionToolbarSkeleton
          filters
          quickFilters={CHARACTERS_ROSTER_FILTERS.length}
          results
          search
          sort
          variant="detail"
        />
      );
    case "ready":
      return toolbar;
    default:
      return assertNever(value);
  }
}
