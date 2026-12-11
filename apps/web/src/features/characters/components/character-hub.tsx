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
  useRelationshipListLink,
} from "@/features/character-relationships";
import {
  CharacterNoteAddButton,
  CharacterNotesTab,
  CharacterRecentNotes,
  useCharacterNotesPreview,
  useCharacterNotesTabReset,
} from "@/features/notes";
import { cn } from "@/lib/utils";

import type { CharacterDetailsMode } from "../model/character-details-context";
import type { CharacterDetailsTab } from "../model/character-routes";
import type { CharacterRevealControl } from "../model/character-spoiler";
import type { CharacterHubLayout } from "../model/use-character-hub-layout";
import type { AppearanceListState } from "./character-appearances";
import type { CharacterRailBlocks } from "./character-overview";

import { type CharacterFactsSummary, factsTotalOf } from "../api/character-facts-summary";
import { characterRouteArgsOf } from "../model/character-details-context";
import { toCharacterDetailsTab } from "../model/character-details-query";
import { CHARACTER_DETAILS_TABS, getCharacterEditPath } from "../model/character-routes";
import { isFieldHidden } from "../model/character-spoiler";
import {
  useCharacterDetailsTab,
  useCharacterFactsSearch,
} from "../model/use-character-details-query";
import { showsCharacterRail } from "../model/use-character-hub-layout";
import { CharacterAppearancesMobile, CharacterAppearancesPanel } from "./character-appearances";
import { CharacterAttitudeCard } from "./character-attitude-card";
import { CharacterContextSelect } from "./character-context-select";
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
  appearance: BookCharacterView | undefined;
  appearances: BookCharacterView[];
  character: CharacterDetailsView;
  facts: CharacterFactsSummary;
  layout: CharacterHubLayout;
  layoutRef: (element: Nullable<HTMLElement>) => void;
  listState: AppearanceListState;
  mode: CharacterDetailsMode;
  onListStateChange: (next: AppearanceListState) => void;
  relationshipScope: CharacterRelationshipScope;
  relationshipSummary: CharacterRelationshipSummaryQuery;
  reveal: CharacterRevealControl;
};

export function CharacterHub({
  appearance,
  appearances,
  character,
  facts,
  layout,
  layoutRef,
  listState,
  mode,
  onListStateChange,
  relationshipScope,
  relationshipSummary,
  reveal,
}: CharacterHubProps) {
  const t = useTranslations("characters.page");
  const tTabs = useTranslations("characters.facts.tabs");
  const [tab, setTab] = useCharacterDetailsTab();
  const [, setFactsSearch] = useCharacterFactsSearch();
  const openRelationshipList = useRelationshipListLink();
  const contextSelectRef = useRef<HTMLButtonElement>(null);
  const [isContextSelectOpen, setContextSelectOpen] = useState(false);
  const appearancesRef = useRef<HTMLDivElement>(null);
  const appearancesFocusPending = useRef(false);
  const [appearancesFocusRequest, setAppearancesFocusRequest] = useState(0);
  const activePanelRef = useRef<HTMLDivElement>(null);
  const overviewPanelRef = useRef<HTMLDivElement>(null);
  const factsPanelRef = useRef<HTMLDivElement>(null);
  const relationshipsPanelRef = useRef<HTMLDivElement>(null);
  const notesPanelRef = useRef<HTMLDivElement>(null);
  const resetNotesTab = useCharacterNotesTabReset();
  const notesContext = characterNotesContext({ appearance, appearances, character, mode });
  const notesPreview = useCharacterNotesPreview({
    enabled: notesContext !== null,
    scope: {
      contextCharacterId: character.id,
      ...(notesContext?.scope.kind === "book" ? { contextBookId: notesContext.scope.book.id } : {}),
    },
  });
  const notesTotal = notesContext === null ? 0 : (notesPreview.data?.totalCount ?? null);
  const panelFocusTarget = useRef<Nullable<CharacterDetailsTab>>(null);
  const [panelFocusRequest, setPanelFocusRequest] = useState(0);
  const relationships = useCharacterRelationshipAuthoring({
    appearance,
    appearances,
    character,
    fallbackFocusRef: activePanelRef,
    scope: relationshipScope,
  });

  const showsRail = showsCharacterRail({ layout, tab });
  const showsRailRelationships = tab !== "relationships";

  useEffect(() => {
    const target = appearancesRef.current;
    if (!appearancesFocusPending.current || target === null) return;
    appearancesFocusPending.current = false;
    target.scrollIntoView({ block: "start" });
    target.focus({ preventScroll: true });
  }, [appearancesFocusRequest, layout, tab]);

  useLayoutEffect(() => {
    const panels = {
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

  function openContextSelect() {
    contextSelectRef.current?.focus();
    setContextSelectOpen(true);
  }

  function openAppearances() {
    appearancesFocusPending.current = true;
    if (layout === "narrow") onListStateChange({ ...listState, mobileOpen: true });
    if (!showsRail) void setTab("overview");
    setAppearancesFocusRequest((request) => request + 1);
  }

  function openTabAndFocusPanel(next: CharacterDetailsTab) {
    panelFocusTarget.current = next;
    void setTab(next);
    setPanelFocusRequest((request) => request + 1);
  }

  function openAllFacts() {
    void setFactsSearch(null);
    openTabAndFocusPanel("facts");
  }

  function openAllNotes() {
    resetNotesTab();
    openTabAndFocusPanel("notes");
  }

  function openAllRelationships() {
    openRelationshipList(null);
    openTabAndFocusPanel("relationships");
  }

  const activeBookId = mode.kind === "book" ? mode.bookId : null;
  const editHref = getCharacterEditPath(characterRouteArgsOf({ characterId: character.id, mode }));
  const chooseBook = appearances.length === 0 ? null : openContextSelect;
  const relationshipTotal = relationshipSummary.data?.totalCount ?? null;
  const appearancesProps = {
    activeBookId,
    appearances,
    characterId: character.id,
    listState,
    onListStateChange,
  };
  const tabItems: PageTabsItem[] = CHARACTER_DETAILS_TABS.map((value) => ({
    badge:
      value === "facts"
        ? tabCountBadge(factsTotalOf(facts))
        : value === "relationships"
          ? tabCountBadge(relationshipSummary.data?.relationshipCount ?? null)
          : value === "notes"
            ? tabCountBadge(notesTotal)
            : undefined,
    label: tTabs(value),
    value,
  }));

  const rail: CharacterRailBlocks = {
    appearances:
      appearances.length === 0 ? null : (
        <div
          aria-label={t("appearancesSection")}
          className="scroll-mt-[calc(var(--shell-header-height)+1rem)] rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          ref={appearancesRef}
          role="region"
          tabIndex={-1}
        >
          {layout === "narrow" ? (
            <CharacterAppearancesMobile {...appearancesProps} />
          ) : (
            <CharacterAppearancesPanel {...appearancesProps} />
          )}
        </div>
      ),
    attitude: <CharacterAttitudeCard appearance={appearance} character={character} />,
    explore: (
      <CharacterExploreCard
        bookId={activeBookId}
        characterId={character.id}
        onChooseBook={chooseBook}
      />
    ),
    quickInfo: (
      <CharacterQuickInfoCard appearance={appearance} character={character} reveal={reveal} />
    ),
    relationships: (
      <CharacterRailCard title={t("hub.relationshipsTitle")}>
        <CharacterRelationshipSummary
          fallbackFocusRef={activePanelRef}
          onCreate={relationships.authoring.actions.onCreate}
          onOpenList={() => openTabAndFocusPanel("relationships")}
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
            appearance={appearance}
            character={character}
            editHref={editHref}
            reveal={reveal}
            stats={
              <CharacterHeroStats
                appearancesCount={appearances.length}
                facts={facts}
                notes={{ count: notesTotal, onOpen: notesContext === null ? null : openAllNotes }}
                onOpenAppearances={openAppearances}
                onOpenFacts={facts.kind === "book" ? openAllFacts : chooseBook}
                onOpenRelationships={openAllRelationships}
                relationships={relationshipSummary}
              />
            }
          />
          <CharacterContextSelect
            appearances={appearances}
            characterId={character.id}
            mode={mode}
            onOpenChange={setContextSelectOpen}
            open={isContextSelectOpen}
            triggerRef={contextSelectRef}
          />
          <PageTabs
            className="gap-5"
            items={tabItems}
            onValueChange={(value) => void setTab(toCharacterDetailsTab(value))}
            value={tab}
          >
            <PageTabsPanel className="flex flex-col gap-6" ref={overviewPanelRef} value="overview">
              <CharacterOverview
                appearance={appearance}
                character={character}
                editHref={editHref}
                facts={facts}
                fallbackFocusRef={activePanelRef}
                inlineRail={layout === "narrow" ? rail : null}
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
                        onOpenAll={openAllNotes}
                        preview={notesPreview}
                      />
                    ),
                  total: notesTotal,
                }}
                onAddRelationship={relationships.authoring.actions.onCreate}
                onChooseBook={chooseBook}
                onOpenAllFacts={openAllFacts}
                relationshipTotal={relationshipTotal}
                reveal={reveal}
              />
            </PageTabsPanel>
            <PageTabsPanel ref={factsPanelRef} value="facts">
              <CharacterFactsTab characterId={character.id} mode={mode} onChooseBook={chooseBook} />
            </PageTabsPanel>
            <PageTabsPanel ref={relationshipsPanelRef} value="relationships">
              <CharacterRelationshipsTab
                actions={relationships.authoring.actions}
                bookOptions={relationships.bookOptions}
                scope={relationshipScope}
              />
            </PageTabsPanel>
            <PageTabsPanel ref={notesPanelRef} value="notes">
              <CharacterNotesTab context={notesContext} />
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
  appearance,
  appearances,
  character,
  mode,
}: {
  appearance: BookCharacterView | undefined;
  appearances: readonly BookCharacterView[];
  character: CharacterDetailsView;
  mode: CharacterDetailsMode;
}): Nullable<NoteCharacterContext> {
  if (appearances.length === 0) return null;
  const bookAppearance = mode.kind === "book" ? appearance : undefined;
  const option = {
    avatarUrl: safePortraitOf(bookAppearance) ?? character.avatar?.urls.thumb ?? null,
    id: character.id,
    name: safeDisplayNameOf(bookAppearance) ?? character.name,
  };
  if (bookAppearance !== undefined) {
    return { character: option, scope: { book: noteBookOf(bookAppearance), kind: "book" } };
  }
  return { character: option, scope: { books: appearances.map(noteBookOf), kind: "global" } };
}

function noteBookOf(appearance: BookCharacterView) {
  return {
    author: null,
    cover: appearance.book.cover,
    id: appearance.book.id,
    title: appearance.book.title,
  };
}

function safeDisplayNameOf(appearance: BookCharacterView | undefined): Nullable<string> {
  if (appearance === undefined || isFieldHidden(appearance.hiddenFields, "displayName"))
    return null;
  return appearance.displayNameIsSpoiler ? null : appearance.displayName;
}

function safePortraitOf(appearance: BookCharacterView | undefined): Nullable<string> {
  if (appearance === undefined || isFieldHidden(appearance.hiddenFields, "portrait")) return null;
  return appearance.portraitIsSpoiler ? null : (appearance.portrait?.urls.thumb ?? null);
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
