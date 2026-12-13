"use client";

import type {
  BookCharacterView,
  CharacterDetailsView,
  Nullable,
  RelationshipCategory,
} from "@app/shared";
import type { ReactNode, RefObject } from "react";

import { useTranslations } from "next-intl";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import type { PageTabsItem } from "@/components/page-tabs";
import type {
  CharacterRelationshipScope,
  CharacterRelationshipSummaryQuery,
} from "@/features/character-relationships";
import type { NoteCharacterContext } from "@/features/notes";

import { PageTabs, PageTabsPanel } from "@/components/page-tabs";
import { Badge } from "@/components/ui/badge";
import {
  CharacterNoteAddButton,
  CharacterRecentNotes,
  useCharacterNotesPreview,
} from "@/features/notes";
import { keepStartInViewUntilLoaded } from "@/lib/reveal-start";
import { cn } from "@/lib/utils";

import type { CharacterDetailsTab, CharacterScopedTab } from "../model/character-routes";
import type { CharacterRevealControl } from "../model/character-spoiler";
import type { CharacterHubLayout } from "../model/use-character-hub-layout";
import type { AppearanceListState } from "./character-appearances";
import type { CharacterRailBlocks } from "./character-overview";

import { type CharacterFactsSummary, factsTotalOf } from "../api/character-facts-summary";
import { useCharacterExploreSummary } from "../api/use-character-explore-summary";
import {
  contextBookIdOf,
  resolveCharacterBookContext,
  resolveCharacterNotesBookContext,
  resolveCharacterRelationshipBookContext,
} from "../model/character-book-context";
import { resolveCharacterBooksTabView } from "../model/character-books-tab";
import { unfilteredTotalOf } from "../model/character-content-total";
import { toCharacterDetailsTab } from "../model/character-details-query";
import { characterFactBooksOf, factBookChoiceOf } from "../model/character-fact-books";
import { heroStatValueOf } from "../model/character-hero-stat";
import { resolveCharacterRailScope } from "../model/character-rail-scope";
import { CHARACTER_DETAILS_TABS, getCharacterEditPath } from "../model/character-routes";
import { useCharacterHubNavigation } from "../model/use-character-hub-navigation";
import { CharacterAppearancesMobile, CharacterAppearancesPanel } from "./character-appearances";
import { CharacterAttitudeCard } from "./character-attitude-card";
import { CharacterBookAddMenu } from "./character-book-add-menu";
import { CharacterBooksTab } from "./character-books-tab";
import { CharacterDetailsHero } from "./character-details-hero";
import { CharacterExploreCard } from "./character-explore-card";
import { CharacterFactsTab } from "./character-facts-tab";
import { CharacterHeroStats } from "./character-hero-stats";
import { CharacterHubNotes } from "./character-hub-notes";
import { CharacterOverview } from "./character-overview";
import { CharacterQuickInfoCard } from "./character-profile-section";
import { CharacterRelationshipsTab } from "./character-relationships-tab";
import {
  CharacterBookSurroundingsCard,
  CharacterSurroundingsCard,
} from "./character-surroundings-card";
import { useCharacterRelationshipAuthoring } from "./use-character-relationship-authoring";

const FOCUSED_PANEL_CLASS_NAME = "scroll-mt-[calc(var(--shell-header-height)+1rem)]";

type CharacterHubProps = {
  appearances: BookCharacterView[];
  character: CharacterDetailsView;
  facts: CharacterFactsSummary;
  layout: CharacterHubLayout;
  layoutRef: (element: Nullable<HTMLElement>) => void;
  listState: AppearanceListState;
  onListStateChange: (next: AppearanceListState) => void;
  relationshipSummary: CharacterRelationshipSummaryQuery;
  reveal: CharacterRevealControl;
};

export function CharacterHub({
  appearances,
  character,
  facts,
  layout,
  layoutRef,
  listState,
  onListStateChange,
  relationshipSummary,
  reveal,
}: CharacterHubProps) {
  const t = useTranslations("characters.page");
  const tTabs = useTranslations("characters.facts.tabs");
  const navigation = useCharacterHubNavigation(appearances);
  const { bookId: selectedBookId, factBookId, noteBook, relContext, tab } = navigation.location;
  const activePanelRef = useRef<HTMLDivElement>(null);
  const overviewPanelRef = useRef<HTMLDivElement>(null);
  const factsPanelRef = useRef<HTMLDivElement>(null);
  const relationshipsPanelRef = useRef<HTMLDivElement>(null);
  const booksPanelRef = useRef<HTMLDivElement>(null);
  const notesPanelRef = useRef<HTMLDivElement>(null);
  const notesContext = characterNotesContext({ appearances, character });
  const notesPreview = useCharacterNotesPreview({
    enabled: notesContext !== null,
    scope: { contextCharacterId: character.id },
  });
  const notesTotal = notesContext === null ? 0 : (notesPreview.data?.totalCount ?? null);
  const exploreSummary = useCharacterExploreSummary({ characterId: character.id });
  const [contentSession, setContentSession] = useState(0);
  const panelFocusTarget = useRef<Nullable<CharacterDetailsTab>>(null);
  const [panelFocusRequest, setPanelFocusRequest] = useState(0);
  const factsContext = resolveCharacterBookContext({
    appearances,
    bookId: factBookId,
    withoutSelection: "onlyBook",
  });
  const notesBookContext = resolveCharacterNotesBookContext({ appearances, bookIds: noteBook });
  const isRelationshipsTab = tab === "relationships";
  const relationshipContext = resolveCharacterRelationshipBookContext({
    appearances,
    contextBookId: isRelationshipsTab ? relContext : null,
    filterBookId: isRelationshipsTab ? navigation.relationshipBookFilterId : null,
  });
  const booksView = resolveCharacterBooksTabView({ appearances, selectedBookId });
  const railScope = resolveCharacterRailScope({
    booksView,
    contexts: {
      facts: factsContext,
      notes: notesBookContext,
      relationships: relationshipContext,
    },
    tab,
  });
  const railBookId = contextBookIdOf(railScope);
  const relationshipScope = {
    characterId: character.id,
    contextBookId: railBookId,
    kind: "character",
  } satisfies CharacterRelationshipScope;
  const relationships = useCharacterRelationshipAuthoring({
    appearances,
    character,
    fallbackFocusRef: activePanelRef,
    scope: relationshipScope,
  });

  const isWide = layout === "wide";
  const showsRail = isWide || tab !== "overview";
  const showsRailRelationships = !isRelationshipsTab;

  useLayoutEffect(() => {
    const panels = {
      books: booksPanelRef,
      facts: factsPanelRef,
      notes: notesPanelRef,
      overview: overviewPanelRef,
      relationships: relationshipsPanelRef,
    } satisfies Record<CharacterDetailsTab, RefObject<Nullable<HTMLDivElement>>>;
    activePanelRef.current = panels[tab].current;
  }, [tab]);

  useEffect(() => {
    if (panelFocusTarget.current !== tab) return;
    panelFocusTarget.current = null;
    let stopRevealing: Nullable<() => void> = null;
    const frame = requestAnimationFrame(() => {
      const panel = activePanelRef.current;
      if (panel === null) return;
      panel.focus({ preventScroll: true });
      stopRevealing = keepStartInViewUntilLoaded(panel);
    });
    return () => {
      cancelAnimationFrame(frame);
      stopRevealing?.();
    };
  }, [panelFocusRequest, tab]);

  function requestPanelFocus(next: CharacterDetailsTab) {
    panelFocusTarget.current = next;
    setPanelFocusRequest((request) => request + 1);
  }

  function startContentSession(next: CharacterDetailsTab) {
    requestPanelFocus(next);
    setContentSession((session) => session + 1);
  }

  function openAll(next: "books" | CharacterScopedTab) {
    startContentSession(next);
    navigation.openAll(next);
  }

  function openImpressionsList() {
    startContentSession("books");
    navigation.openImpressions();
  }

  function openBook(bookId: string) {
    if (tab === "books") navigation.booksList.memory.requestFocus({ kind: "detail" });
    else requestPanelFocus("books");
    navigation.openBook(bookId);
  }

  function returnToBooksList() {
    if (navigation.returnToBooksList() === "fresh") requestPanelFocus("books");
  }

  function openBookContent(content: { bookId: string; tab: CharacterScopedTab }) {
    startContentSession(content.tab);
    navigation.openBookContent(content);
  }

  function openRailCategory(category: Nullable<RelationshipCategory>) {
    startContentSession("relationships");
    navigation.openRelationshipCategory({ bookId: railBookId, category });
  }

  function recoverContext(next: CharacterScopedTab) {
    requestPanelFocus(next);
    navigation.recoverContext(next);
  }

  const globalEditHref = getCharacterEditPath({ characterId: character.id });
  const relationshipTotal = relationshipSummary.data?.totalCount ?? null;
  const factBooks = factBookChoiceOf(
    characterFactBooksOf({
      appearances,
      context: resolveCharacterBookContext({
        appearances,
        bookId: null,
        withoutSelection: "onlyBook",
      }),
    }),
  );
  const appearancesProps = {
    activeBookId:
      tab === "books" && booksView.kind === "detail" ? booksView.appearance.bookId : null,
    appearances,
    listState,
    onListStateChange,
    onOpenAll: returnToBooksList,
    onOpenBook: openBook,
  };
  const tabCounts = {
    books: appearances.length,
    facts: factsTotalOf(facts),
    notes: notesTotal,
    overview: null,
    relationships: relationshipSummary.data?.relationshipCount ?? null,
  } satisfies Record<CharacterDetailsTab, Nullable<number>>;
  const unfilteredTotals = {
    facts: unfilteredTotalOf({
      context: factsContext,
      globalTotal: tabCounts.facts,
      summary: exploreSummary.data,
      tab: "facts",
    }),
    notes: unfilteredTotalOf({
      context: notesBookContext,
      globalTotal: tabCounts.notes,
      summary: exploreSummary.data,
      tab: "notes",
    }),
    relationships: unfilteredTotalOf({
      context: relationshipContext,
      globalTotal: tabCounts.relationships,
      summary: exploreSummary.data,
      tab: "relationships",
    }),
  };
  const notesStat = {
    onOpen: notesContext === null ? null : () => openAll("notes"),
    value: heroStatValueOf({ count: notesTotal, isError: notesPreview.isError }),
  };
  const tabItems: PageTabsItem[] = CHARACTER_DETAILS_TABS.map((value) => ({
    badge: tabCountBadge(tabCounts[value]),
    label: tTabs(value),
    value,
  }));

  const rail: CharacterRailBlocks = {
    appearances: isWide ? (
      <CharacterAppearancesPanel {...appearancesProps} fallbackFocusRef={activePanelRef} />
    ) : (
      <CharacterAppearancesMobile {...appearancesProps} />
    ),
    attitude: <CharacterAttitudeCard character={character} />,
    explore:
      railScope.kind === "unavailable" ? null : (
        <CharacterExploreCard
          appearances={appearances}
          characterId={character.id}
          fallbackFocusRef={activePanelRef}
          scope={railScope}
          summary={exploreSummary}
        />
      ),
    quickInfo: <CharacterQuickInfoCard character={character} />,
    relationships:
      railScope.kind === "unavailable" ? null : (
        <CharacterSurroundingsCard
          exploreSummary={exploreSummary}
          fallbackFocusRef={activePanelRef}
          onCreate={relationships.authoring.actions.onCreate}
          onOpenCategory={openRailCategory}
          relationshipSummary={relationshipSummary}
          scope={railScope}
        />
      ),
  };
  const booksRail =
    booksView.kind === "detail" ? (
      <>
        {isWide && appearances.length > 1 ? (
          <CharacterAppearancesPanel
            {...appearancesProps}
            fallbackFocusRef={activePanelRef}
            variant="book-navigation"
          />
        ) : null}
        <CharacterBookSurroundingsCard
          exploreSummary={exploreSummary}
          fallbackFocusRef={activePanelRef}
          onCreate={relationships.authoring.actions.onCreate}
          onOpenCategory={openRailCategory}
          relationshipSummary={relationshipSummary}
          scope={{ appearance: booksView.appearance, kind: "book" }}
        />
        {rail.explore}
        {rail.quickInfo}
      </>
    ) : (
      <>
        {rail.quickInfo}
        {rail.attitude}
        {rail.relationships}
        {rail.explore}
      </>
    );

  return (
    <>
      <div
        className={cn(
          "grid gap-6 motion-safe:animate-in motion-safe:duration-500 motion-safe:fill-mode-both motion-safe:fade-in",
          isWide && "grid-cols-[minmax(0,1fr)_20rem] items-start gap-8",
        )}
        ref={layoutRef}
      >
        <article className="flex min-w-0 flex-col gap-4">
          <CharacterDetailsHero
            character={character}
            editHref={globalEditHref}
            stats={
              <CharacterHeroStats
                appearancesCount={appearances.length}
                facts={facts}
                notes={notesStat}
                onOpenAppearances={() => openAll("books")}
                onOpenFacts={appearances.length === 0 ? null : () => openAll("facts")}
                onOpenRelationships={() => openAll("relationships")}
                relationships={relationshipSummary}
              />
            }
          />
          <PageTabs
            className="gap-5"
            items={tabItems}
            onValueChange={(value) => navigation.switchTab(toCharacterDetailsTab(value))}
            value={tab}
          >
            <PageTabsPanel className="flex flex-col gap-6" ref={overviewPanelRef} value="overview">
              <CharacterOverview
                appearances={appearances}
                character={character}
                editHref={globalEditHref}
                factBooks={factBooks}
                facts={facts}
                fallbackFocusRef={activePanelRef}
                inlineRail={isWide ? null : rail}
                notes={{
                  addAction:
                    notesContext === null ? null : (
                      <CharacterNoteAddButton
                        context={notesContext}
                        fallbackFocusRef={activePanelRef}
                      />
                    ),
                  recent:
                    notesContext === null ? null : (
                      <CharacterRecentNotes
                        context={notesContext}
                        onOpenAll={() => openAll("notes")}
                        preview={notesPreview}
                      />
                    ),
                  total: notesTotal,
                }}
                onAddRelationship={relationships.authoring.actions.onCreate}
                onOpenAllFacts={() => openAll("facts")}
                onOpenAllImpressions={openImpressionsList}
                onOpenBook={openBook}
                onOpenBooks={() => openAll("books")}
                relationshipTotal={relationshipTotal}
                reveal={reveal}
              />
            </PageTabsPanel>
            <PageTabsPanel className={FOCUSED_PANEL_CLASS_NAME} ref={factsPanelRef} value="facts">
              <CharacterFactsTab
                appearances={appearances}
                characterId={character.id}
                context={factsContext}
                key={contentSession}
                onOpenBooks={() => openAll("books")}
                onRecover={() => recoverContext("facts")}
                onSelectBook={(bookId) => navigation.selectContextBook({ bookId, tab: "facts" })}
                unfilteredTotal={unfilteredTotals.facts}
              />
            </PageTabsPanel>
            <PageTabsPanel
              className={FOCUSED_PANEL_CLASS_NAME}
              ref={relationshipsPanelRef}
              value="relationships"
            >
              <CharacterRelationshipsTab
                actions={relationships.authoring.actions}
                bookOptions={relationships.bookOptions}
                context={relationshipContext}
                key={contentSession}
                onRecover={() => recoverContext("relationships")}
                onSelectBook={(bookId) =>
                  navigation.selectContextBook({ bookId, tab: "relationships" })
                }
                scope={relationshipScope}
                unfilteredTotal={unfilteredTotals.relationships}
              />
            </PageTabsPanel>
            <PageTabsPanel className={FOCUSED_PANEL_CLASS_NAME} ref={booksPanelRef} value="books">
              <CharacterBooksTab
                appearances={appearances}
                characterId={character.id}
                exploreSummary={exploreSummary}
                fallbackFocusRef={activePanelRef}
                key={contentSession}
                layout={layout}
                list={navigation.booksList}
                onOpenBookContent={openBookContent}
                onReturnToList={returnToBooksList}
                onSelectBook={navigation.openBook}
                renderAddMenu={({ book }) =>
                  notesContext === null ? null : (
                    <CharacterBookAddMenu
                      book={{ id: book.id, title: book.title }}
                      characterId={character.id}
                      className="flex-1 sm:flex-none"
                      fallbackFocusRef={activePanelRef}
                      noteContext={notesContext}
                      onAddRelationship={relationships.authoring.actions.onCreate}
                    />
                  )
                }
              />
            </PageTabsPanel>
            <PageTabsPanel className={FOCUSED_PANEL_CLASS_NAME} ref={notesPanelRef} value="notes">
              <CharacterHubNotes
                bookContext={notesBookContext}
                bookOptions={relationships.bookOptions}
                characterId={character.id}
                key={contentSession}
                noteContext={notesContext}
                onClearBookSubset={navigation.clearNoteBookSubset}
                onOpenBooks={() => openAll("books")}
                onRecover={() => recoverContext("notes")}
                onSelectBook={(bookId) => navigation.selectContextBook({ bookId, tab: "notes" })}
                unfilteredTotal={unfilteredTotals.notes}
              />
            </PageTabsPanel>
          </PageTabs>
        </article>

        {showsRail ? (
          <aside
            aria-label={t("hub.railLabel")}
            className={cn("flex min-w-0 flex-col gap-5", isWide && "details-sidebar-leaf")}
          >
            {tab === "books" ? (
              booksRail
            ) : (
              <>
                {rail.quickInfo}
                {rail.attitude}
                {rail.appearances}
                {showsRailRelationships ? rail.relationships : null}
                {rail.explore}
              </>
            )}
          </aside>
        ) : null}
      </div>
      {relationships.authoring.dialogs}
    </>
  );
}

function characterNotesContext({
  appearances,
  character,
}: {
  appearances: readonly BookCharacterView[];
  character: CharacterDetailsView;
}): Nullable<NoteCharacterContext> {
  if (appearances.length === 0) return null;
  return {
    character: {
      avatarUrl: character.avatar?.urls.thumb ?? null,
      id: character.id,
      name: character.name,
    },
    scope: { books: appearances.map(noteBookOf), kind: "global" },
  };
}

function noteBookOf(appearance: BookCharacterView) {
  return {
    author: null,
    cover: appearance.book.cover,
    id: appearance.book.id,
    title: appearance.book.title,
  };
}

function tabCountBadge(count: Nullable<number>): ReactNode {
  if (count === null || count <= 0) return undefined;

  return (
    <>
      <span className="sr-only">, </span>
      <Badge className="ml-1.5" variant="secondary">
        {count}
      </Badge>
    </>
  );
}
