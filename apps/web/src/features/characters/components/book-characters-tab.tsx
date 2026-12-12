"use client";

import type { BookCharacterRosterItem, BookView, Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import type { RefetchErrorState } from "@/components/refetch-error-banner";
import type { InfiniteScrollState } from "@/hooks/use-infinite-scroll-sentinel";

import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { focusedElement } from "@/features/character-relationships";
import { useRouter } from "@/i18n/navigation";

import { useBookCharacterSummary } from "../api/use-book-character-summary";
import { useBookCharactersInfinite } from "../api/use-book-characters-infinite";
import { useUnlinkCharacter } from "../api/use-unlink-character";
import { getCharacterDetailsPath } from "../model/character-routes";
import { toCharacterBookContext } from "../model/characters-roster-query";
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

type RosterListProps = {
  addButtonRef: RefObject<Nullable<HTMLButtonElement>>;
  bookId: string;
  characters: ReturnType<typeof useBookCharactersInfinite>;
  hasActiveCriteria: boolean;
  hasError: boolean;
  items: BookCharacterRosterItem[];
  onAdd: () => void;
  onClearCriteria: () => void;
  onRetry: () => void;
  onUnlink: (characterId: string, trigger: Nullable<HTMLElement>) => void;
};

type UnlinkTarget = {
  characterId: string;
  open: boolean;
};

export function BookCharactersTab({
  addButtonRef,
  book,
  countError,
  onAdd,
}: BookCharactersTabProps) {
  const bookId = book.id;
  const t = useTranslations("characters.states");
  const tToast = useTranslations("characters.toast");

  const bookContext = toCharacterBookContext(book);
  const roster = useCharactersRosterQuery(bookContext);
  const characters = useBookCharactersInfinite(bookId, roster.listParams);
  const summary = useBookCharacterSummary(bookId, bookContext);
  const unlinkCharacter = useUnlinkCharacter();
  const router = useRouter();

  const [unlinkTarget, setUnlinkTarget] = useState<Nullable<UnlinkTarget>>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const rosterStartRef = useRef<HTMLDivElement>(null);
  const rosterCriteriaKey = JSON.stringify(roster.listParams);
  const previousCriteriaKey = useRef(rosterCriteriaKey);
  const previousIsEmptyBook = useRef<Nullable<boolean>>(null);
  const unlinkTriggerRef = useRef<Nullable<HTMLElement>>(null);

  const rosterItems = (characters.data?.pages ?? []).flatMap((page) => page.items);
  const hasLoadedRoster = characters.data !== undefined;
  const hasRosterError = characters.isError && !hasLoadedRoster;
  const isRosterSettled = hasLoadedRoster && !characters.isPlaceholderData;
  const isEmptyBook = isRosterSettled && rosterItems.length === 0 && !roster.hasActiveCriteria;
  const showControls = !isEmptyBook && (hasLoadedRoster || roster.hasActiveCriteria);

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

  function openDetails(characterId: string) {
    router.push(getCharacterDetailsPath({ bookId, characterId, tab: "books" }));
  }

  function retryRoster() {
    void characters.refetch();
    if (summary.isLoadingError) void summary.refetch();
  }

  function requestUnlink(characterId: string, trigger: Nullable<HTMLElement>) {
    unlinkTriggerRef.current = trigger;
    setUnlinkTarget({ characterId, open: true });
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
    if (unlinkTarget === null) return;
    unlinkCharacter.mutate(
      { bookId, characterId: unlinkTarget.characterId },
      {
        onError: () => toast.error(tToast("unlinkError")),
        onSuccess: () => {
          toast.success(tToast("unlinked"));
          unlinkTriggerRef.current = null;
          closeUnlink();
        },
      },
    );
  }

  return (
    <div className="@container/roster flex scroll-mt-4 flex-col gap-5" ref={rosterStartRef}>
      <RefetchErrorBanner message={t("countError")} state={hasLoadedRoster ? countError : null} />

      {showControls ? (
        <CharactersToolbar
          addButtonRef={addButtonRef}
          onAdd={onAdd}
          roster={roster}
          summary={summary.data}
          summaryPending={summary.isPending}
        />
      ) : null}

      <RosterList
        addButtonRef={addButtonRef}
        bookId={bookId}
        characters={characters}
        hasActiveCriteria={roster.hasActiveCriteria}
        hasError={hasRosterError}
        items={rosterItems}
        onAdd={onAdd}
        onClearCriteria={roster.clearSearchAndFilters}
        onRetry={retryRoster}
        onUnlink={requestUnlink}
      />

      {unlinkTarget === null ? null : (
        <UnlinkCharacterDialog
          isUnlinking={unlinkCharacter.isPending}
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
    </div>
  );
}

function RosterList({
  addButtonRef,
  bookId,
  characters,
  hasActiveCriteria,
  hasError,
  items,
  onAdd,
  onClearCriteria,
  onRetry,
  onUnlink,
}: RosterListProps) {
  const t = useTranslations("characters.states");

  if (hasError) {
    return (
      <div aria-live="assertive" role="alert">
        <CharactersErrorState onRetry={onRetry} />
      </div>
    );
  }

  if (characters.isPending || characters.isPlaceholderData) {
    return <CharactersRosterSkeleton />;
  }

  if (items.length === 0 && !hasActiveCriteria) {
    return <CharactersEmptyState addRef={addButtonRef} onAdd={onAdd} />;
  }

  if (items.length === 0) {
    return <CharactersNoResults onClear={onClearCriteria} />;
  }

  return (
    <div className="flex flex-col gap-6">
      <ul className={CHARACTERS_ROSTER_GRID}>
        {items.map((character) => (
          <li className="flex" key={character.id}>
            <CharacterCard
              bookId={bookId}
              character={character}
              onUnlink={(trigger) => onUnlink(character.characterId, trigger)}
            />
          </li>
        ))}
      </ul>

      <InfiniteScrollFooter
        errorLabel={t("loadMoreError")}
        onLoadMore={() => void characters.fetchNextPage()}
        state={toLoadMoreState(characters)}
      />
    </div>
  );
}

function toLoadMoreState(characters: RosterListProps["characters"]): InfiniteScrollState {
  if (characters.isFetchNextPageError) return "error";
  if (!characters.hasNextPage) return "none";
  return characters.isFetching ? "loading" : "idle";
}
