"use client";

import type { BookCharacterView, CharacterDetailsView, Nullable } from "@app/shared";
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
  CharacterRelationshipSummary,
  useRelationshipListReset,
} from "@/features/character-relationships";
import {
  CharacterNoteAddButton,
  CharacterNotesTab,
  CharacterRecentNotes,
  useCharacterNotesPreview,
  useCharacterNotesTabReset,
} from "@/features/notes";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

import type { CharacterDetailsTab, CharacterDetailsTarget } from "../model/character-routes";
import type { CharacterRevealControl } from "../model/character-spoiler";
import type { CharacterHubLayout } from "../model/use-character-hub-layout";
import type { AppearanceListState } from "./character-appearances";
import type { CharacterRailBlocks } from "./character-overview";

import { type CharacterFactsSummary, factsTotalOf } from "../api/character-facts-summary";
import { toCharacterDetailsTab } from "../model/character-details-query";
import { characterFactBooksOf, factBookChoiceOf } from "../model/character-fact-books";
import { heroStatValueOf } from "../model/character-hero-stat";
import {
  relationshipContextBookIdOf,
  resolveCharacterRelationshipContext,
} from "../model/character-relationship-context";
import {
  CHARACTER_DETAILS_TAB_DEFAULT,
  CHARACTER_DETAILS_TABS,
  getCharacterDetailsPath,
  getCharacterEditPath,
} from "../model/character-routes";
import {
  useCharacterFactsFilters,
  useCharacterHubLocation,
} from "../model/use-character-details-query";
import { showsCharacterRail } from "../model/use-character-hub-layout";
import { CharacterAppearancesMobile, CharacterAppearancesPanel } from "./character-appearances";
import { CharacterAttitudeCard } from "./character-attitude-card";
import { CharacterBooksTab } from "./character-books-tab";
import { CharacterDetailsHero } from "./character-details-hero";
import { CharacterExploreCard } from "./character-explore-card";
import { CharacterFactsTab } from "./character-facts-tab";
import { CharacterHeroStats } from "./character-hero-stats";
import { CharacterOverview } from "./character-overview";
import { CharacterQuickInfoCard } from "./character-profile-section";
import { CharacterRailCard } from "./character-rail-card";
import { CharacterRelationshipsTab } from "./character-relationships-tab";
import { useCharacterRelationshipAuthoring } from "./use-character-relationship-authoring";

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
  const router = useRouter();
  const [{ bookId: selectedBookId, relContext, tab }, setLocation] = useCharacterHubLocation();
  const [, setFactsFilters] = useCharacterFactsFilters();
  const resetRelationshipList = useRelationshipListReset();
  const activePanelRef = useRef<HTMLDivElement>(null);
  const overviewPanelRef = useRef<HTMLDivElement>(null);
  const factsPanelRef = useRef<HTMLDivElement>(null);
  const relationshipsPanelRef = useRef<HTMLDivElement>(null);
  const booksPanelRef = useRef<HTMLDivElement>(null);
  const notesPanelRef = useRef<HTMLDivElement>(null);
  const resetNotesTab = useCharacterNotesTabReset();
  const notesContext = characterNotesContext({ appearances, character });
  const notesPreview = useCharacterNotesPreview({
    enabled: notesContext !== null,
    scope: { contextCharacterId: character.id, readerSafe: true },
  });
  const [notesSession, setNotesSession] = useState({ id: 0, revealRequested: false });
  const notesTotal = notesContext === null ? 0 : (notesPreview.data?.totalCount ?? null);
  const [booksListSession, setBooksListSession] = useState(0);
  const panelFocusTarget = useRef<Nullable<CharacterDetailsTab>>(null);
  const [panelFocusRequest, setPanelFocusRequest] = useState(0);
  const relationshipContext = resolveCharacterRelationshipContext({
    appearances,
    relContext: tab === "relationships" ? relContext : null,
  });
  const relationshipScope = {
    characterId: character.id,
    contextBookId: relationshipContextBookIdOf(relationshipContext),
    kind: "character",
  } satisfies CharacterRelationshipScope;
  const relationships = useCharacterRelationshipAuthoring({
    appearances,
    character,
    fallbackFocusRef: activePanelRef,
    scope: relationshipScope,
  });

  const showsRail = showsCharacterRail({ layout, tab });
  const showsRailRelationships = tab !== "relationships";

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
    const frame = requestAnimationFrame(() =>
      activePanelRef.current?.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(frame);
  }, [panelFocusRequest, tab]);

  function requestPanelFocus(next: CharacterDetailsTab) {
    panelFocusTarget.current = next;
    setPanelFocusRequest((request) => request + 1);
  }

  function tabLocation(next: CharacterDetailsTab) {
    return {
      tab: next,
      ...(tab === "books" && next !== "books" ? { bookId: null, impressions: null } : {}),
      ...(tab === "relationships" && next !== "relationships" ? { relContext: null } : {}),
    };
  }

  function changeTab(next: CharacterDetailsTab) {
    void setLocation(tabLocation(next));
  }

  function openTabAndFocusPanel(next: CharacterDetailsTab) {
    requestPanelFocus(next);
    changeTab(next);
  }

  function openBooksList() {
    requestPanelFocus("books");
    setBooksListSession((session) => session + 1);
    void setLocation({ bookId: null, impressions: null, tab: "books" });
  }

  function openImpressionsList() {
    requestPanelFocus("books");
    setBooksListSession((session) => session + 1);
    void setLocation({ bookId: null, impressions: true, tab: "books" });
  }

  function openBook(bookId: string) {
    requestPanelFocus("books");
    void setLocation({ bookId, impressions: null, tab: "books" }, { history: "push" });
  }

  function openTarget(target: CharacterDetailsTarget) {
    requestPanelFocus(target.tab ?? CHARACTER_DETAILS_TAB_DEFAULT);
    router.push(getCharacterDetailsPath({ ...target, characterId: character.id }), {
      scroll: false,
    });
  }

  function openFacts(factBookId: Nullable<string>) {
    void setFactsFilters({ factBookId, q: null });
    openTabAndFocusPanel("facts");
  }

  function openAllFacts() {
    openFacts(null);
  }

  function showBookRecords(bookId: string) {
    openFacts(appearances.length > 1 ? bookId : null);
  }

  function openAllNotes() {
    resetNotesTab();
    setNotesSession((session) => ({ id: session.id + 1, revealRequested: false }));
    openTabAndFocusPanel("notes");
  }

  function showHiddenNotes(bookId: string) {
    setNotesSession((session) => ({ id: session.id + 1, revealRequested: true }));
    router.push(
      getCharacterDetailsPath({
        characterId: character.id,
        ...(appearances.length > 1 ? { noteBook: bookId } : {}),
        tab: "notes",
      }),
      { scroll: false },
    );
  }

  function settleNotesReveal() {
    setNotesSession((session) => ({ ...session, revealRequested: false }));
  }

  function openGlobalRelationships() {
    requestPanelFocus("relationships");
    void setLocation({ ...tabLocation("relationships"), relContext: null });
  }

  function openAllRelationships() {
    resetRelationshipList();
    openGlobalRelationships();
  }

  const globalEditHref = getCharacterEditPath({ characterId: character.id });
  const exploreBookId = tab === "books" ? selectedBookId : relationshipScope.contextBookId;
  const relationshipTotal = relationshipSummary.data?.totalCount ?? null;
  const factBooks = factBookChoiceOf(characterFactBooksOf({ appearances, factBookId: null }));
  const appearancesProps = {
    activeBookId: tab === "books" ? selectedBookId : null,
    appearances,
    listState,
    onListStateChange,
    onOpenAll: openBooksList,
    onOpenBook: openBook,
  };
  const tabCounts = {
    books: appearances.length,
    facts: factsTotalOf(facts),
    notes: notesTotal,
    overview: null,
    relationships: relationshipSummary.data?.relationshipCount ?? null,
  } satisfies Record<CharacterDetailsTab, Nullable<number>>;
  const notesStat = {
    onOpen: notesContext === null ? null : openAllNotes,
    value: heroStatValueOf({ count: notesTotal, isError: notesPreview.isError }),
  };
  const tabItems: PageTabsItem[] = CHARACTER_DETAILS_TABS.map((value) => ({
    badge: tabCountBadge(tabCounts[value]),
    label: tTabs(value),
    value,
  }));

  const rail: CharacterRailBlocks = {
    appearances:
      layout === "narrow" ? (
        <CharacterAppearancesMobile {...appearancesProps} />
      ) : (
        <CharacterAppearancesPanel {...appearancesProps} />
      ),
    attitude: <CharacterAttitudeCard character={character} />,
    explore: (
      <CharacterExploreCard
        appearances={appearances}
        characterId={character.id}
        onOpenBooks={openBooksList}
        selectedBookId={exploreBookId}
      />
    ),
    quickInfo: <CharacterQuickInfoCard character={character} />,
    relationships: (
      <CharacterRailCard title={t("hub.relationshipsTitle")}>
        <CharacterRelationshipSummary
          fallbackFocusRef={activePanelRef}
          onCreate={relationships.authoring.actions.onCreate}
          onOpenList={openGlobalRelationships}
          summary={relationshipSummary}
        />
      </CharacterRailCard>
    ),
  };

  return (
    <>
      <div
        className={cn(
          "grid gap-6 motion-safe:animate-in motion-safe:duration-500 motion-safe:fill-mode-both motion-safe:fade-in",
          showsRail && "grid-cols-[minmax(0,1fr)_20rem] items-start gap-8",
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
                onOpenAppearances={openBooksList}
                onOpenFacts={appearances.length === 0 ? null : openAllFacts}
                onOpenRelationships={openAllRelationships}
                relationships={relationshipSummary}
              />
            }
          />
          <PageTabs
            className="gap-5"
            items={tabItems}
            onValueChange={(value) => changeTab(toCharacterDetailsTab(value))}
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
                inlineRail={layout === "narrow" ? rail : null}
                notes={{
                  addAction:
                    notesContext === null ? null : (
                      <CharacterNoteAddButton
                        context={notesContext}
                        fallbackFocusRef={activePanelRef}
                        onShowHiddenNotes={showHiddenNotes}
                      />
                    ),
                  recent:
                    notesContext === null ? null : (
                      <CharacterRecentNotes
                        context={notesContext}
                        onOpenAll={openAllNotes}
                        onShowHiddenNotes={showHiddenNotes}
                        preview={notesPreview}
                      />
                    ),
                  total: notesTotal,
                }}
                onAddRelationship={relationships.authoring.actions.onCreate}
                onOpenAllFacts={openAllFacts}
                onOpenAllImpressions={openImpressionsList}
                onOpenBook={openBook}
                onOpenBooks={openBooksList}
                onShowBookRecords={showBookRecords}
                relationshipTotal={relationshipTotal}
                reveal={reveal}
              />
            </PageTabsPanel>
            <PageTabsPanel ref={factsPanelRef} value="facts">
              <CharacterFactsTab
                appearances={appearances}
                characterId={character.id}
                onOpenBooks={openBooksList}
              />
            </PageTabsPanel>
            <PageTabsPanel ref={relationshipsPanelRef} value="relationships">
              <CharacterRelationshipsTab
                actions={relationships.authoring.actions}
                bookOptions={relationships.bookOptions}
                context={relationshipContext}
                onShowAll={openGlobalRelationships}
                scope={relationshipScope}
              />
            </PageTabsPanel>
            <PageTabsPanel ref={booksPanelRef} value="books">
              <CharacterBooksTab
                appearances={appearances}
                characterId={character.id}
                fallbackFocusRef={activePanelRef}
                key={booksListSession}
                onOpenTarget={openTarget}
                renderNoteAction={(bookId) =>
                  notesContext === null ? null : (
                    <CharacterNoteAddButton
                      bookId={bookId}
                      context={notesContext}
                      fallbackFocusRef={activePanelRef}
                      onShowHiddenNotes={showHiddenNotes}
                    />
                  )
                }
              />
            </PageTabsPanel>
            <PageTabsPanel ref={notesPanelRef} value="notes">
              <CharacterNotesTab
                context={notesContext}
                key={notesSession.id}
                onOpenBooks={openBooksList}
                reveal={{
                  onSettled: settleNotesReveal,
                  requested: notesSession.revealRequested,
                }}
              />
            </PageTabsPanel>
          </PageTabs>
        </article>

        {showsRail ? (
          <aside
            aria-label={t("hub.railLabel")}
            className="details-sidebar-leaf flex min-w-0 flex-col gap-5"
          >
            {rail.quickInfo}
            {rail.attitude}
            {rail.appearances}
            {showsRailRelationships ? rail.relationships : null}
            {rail.explore}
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
