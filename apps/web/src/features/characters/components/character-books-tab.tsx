"use client";

import type { BookCharacterView, Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";

import { ActiveFiltersClearAll } from "@/components/catalog/active-filters";
import { CollectionResultsStatus } from "@/components/catalog/collection-results-status";
import { CollectionToolbar } from "@/components/catalog/collection-toolbar";
import { QuickFiltersRow } from "@/components/catalog/quick-filters-row";
import { DebouncedSearchInput } from "@/components/debounced-search-input";
import { DetailSectionHeader } from "@/components/detail-section-header";
import { UiIcon } from "@/components/icons";
import { TooltipHint } from "@/components/tooltip-hint";
import { Button } from "@/components/ui/button";
import { ChipGroup } from "@/components/ui/chip-group";
import { useBookTabScrollAnchor } from "@/hooks/use-book-tab-scroll-anchor";
import { assertNever } from "@/lib/assert-never";
import { keepStartInViewUntilLoaded } from "@/lib/reveal-start";

import type { CharacterBooksListMemory } from "../model/character-books-list-memory";
import type {
  CharacterBooksFilters,
  CharacterBooksFocus,
  CharacterBooksTabView,
} from "../model/character-books-tab";
import type { CharacterExploreSummaryQuery } from "../model/character-explore-state";
import type { CharacterScopedTab } from "../model/character-routes";
import type { CharacterHubLayout } from "../model/use-character-hub-layout";

import {
  CHARACTER_BOOKS_IMPRESSION_FILTERS,
  CHARACTER_BOOKS_LIST,
  countCharacterBooksByImpression,
  filterCharacterBooks,
  hasCharacterBooksCriteria,
  resolveCharacterBooksTabView,
  showsCharacterBooksSearch,
} from "../model/character-books-tab";
import {
  useCharacterBookSelection,
  useCharacterBooksImpressionsFilter,
} from "../model/use-character-details-query";
import { CharacterAddAppearanceDialog } from "./character-add-appearance-dialog";
import { CharacterAppearanceRow } from "./character-appearances";
import { CharacterBookAppearance } from "./character-book-appearance";
import { CharacterBookSwitcher } from "./character-book-switcher";
import { CharacterBooksRecovery } from "./character-books-recovery";

type CharacterBooksListProps = {
  appearances: BookCharacterView[];
  characterId: string;
  filters: CharacterBooksFilters;
  listMemory: CharacterBooksListMemory;
  onAddAppearance: () => void;
  onFiltersChange: (next: CharacterBooksFilters) => void;
  onSelect: (bookId: string) => void;
};

type CharacterBooksListState = {
  memory: CharacterBooksListMemory;
  onQueryChange: (query: string) => void;
  query: string;
};

type CharacterBooksTabContentProps = Omit<
  CharacterBooksTabProps,
  "list" | "onReturnToList" | "onSelectBook"
> &
  CharacterBooksListProps & {
    onBack: () => void;
    onUnlinked: () => void;
    view: CharacterBooksTabView;
  };

type CharacterBooksTabProps = {
  appearances: BookCharacterView[];
  characterId: string;
  characterName: string;
  exploreSummary: CharacterExploreSummaryQuery;
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
  layout: CharacterHubLayout;
  list: CharacterBooksListState;
  onOpenBookContent: (content: { bookId: string; tab: CharacterScopedTab }) => void;
  onReturnToList: () => void;
  onSelectBook: (bookId: string) => void;
};

export function CharacterBooksTab({
  appearances,
  characterId,
  characterName,
  exploreSummary,
  fallbackFocusRef,
  layout,
  list,
  onOpenBookContent,
  onReturnToList,
  onSelectBook,
}: CharacterBooksTabProps) {
  const [selectedBookId, setSelectedBookId] = useCharacterBookSelection();
  const [impressions, setImpressions] = useCharacterBooksImpressionsFilter();
  const [isAddOpen, setAddOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const { memory: listMemory, onQueryChange, query } = list;
  const view = resolveCharacterBooksTabView({ appearances, selectedBookId });

  useEffect(() => {
    const request = listMemory.takeFocusRequest();
    if (request === null) return;
    const selector = focusSelectorOf(request);
    const target =
      selector === null
        ? null
        : (containerRef.current?.querySelector<HTMLElement>(selector) ?? null);
    const panel = fallbackFocusRef.current;
    if (target === null) {
      panel?.focus({ preventScroll: true });
      return;
    }
    target.focus({ preventScroll: request.kind !== "row" });
    if (request.kind !== "detail" || panel === null) return;
    return keepStartInViewUntilLoaded(panel);
  }, [fallbackFocusRef, listMemory, selectedBookId]);

  function changeFilters(next: CharacterBooksFilters) {
    onQueryChange(next.query);
    void setImpressions(next.impressions);
  }

  function selectBook(bookId: string) {
    listMemory.requestFocus({ kind: "detail" });
    onSelectBook(bookId);
  }

  function returnAfterUnlink() {
    void setSelectedBookId(null, { history: "replace" });
  }

  function openLinkedBook(bookId: string) {
    setAddOpen(false);
    selectBook(bookId);
  }

  return (
    <div ref={containerRef}>
      <CharacterBooksTabContent
        appearances={appearances}
        characterId={characterId}
        characterName={characterName}
        exploreSummary={exploreSummary}
        fallbackFocusRef={fallbackFocusRef}
        filters={{ impressions, query }}
        layout={layout}
        listMemory={listMemory}
        onAddAppearance={() => setAddOpen(true)}
        onBack={onReturnToList}
        onFiltersChange={changeFilters}
        onOpenBookContent={onOpenBookContent}
        onSelect={selectBook}
        onUnlinked={returnAfterUnlink}
        view={view}
      />
      <CharacterAddAppearanceDialog
        characterId={characterId}
        linkedBookIds={appearances.map((appearance) => appearance.bookId)}
        onLinked={openLinkedBook}
        onOpenChange={setAddOpen}
        open={isAddOpen}
      />
    </div>
  );
}

function AddAppearanceButton({ onClick }: { onClick: () => void }) {
  const t = useTranslations("characters.page.hub.books.addAppearance");

  return (
    <Button aria-haspopup="dialog" onClick={onClick} size="card">
      <UiIcon name="plus" size={16} />
      {t("action")}
    </Button>
  );
}

function CharacterBooksEmpty({ onAddAppearance }: { onAddAppearance: () => void }) {
  const tPage = useTranslations("characters.page");
  const t = useTranslations("characters.page.hub.books.empty");
  const titleId = useId();

  return (
    <div className="flex flex-col gap-4">
      <DetailSectionHeader title={tPage("appearancesSection")} />
      <section
        aria-labelledby={titleId}
        className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-card/60 px-6 py-10 text-center"
      >
        <span className="grid size-12 place-items-center rounded-full bg-accent text-icon">
          <UiIcon name="book" size={20} />
        </span>
        <h3 className="font-heading text-lg font-semibold text-ink" id={titleId}>
          {t("title")}
        </h3>
        <p className="max-w-md text-sm text-muted-foreground">{t("description")}</p>
        <AddAppearanceButton onClick={onAddAppearance} />
      </section>
    </div>
  );
}

function CharacterBooksList({
  appearances,
  characterId,
  filters,
  listMemory,
  onAddAppearance,
  onFiltersChange,
  onSelect,
}: CharacterBooksListProps) {
  const t = useTranslations("characters.page");
  const tBooks = useTranslations("characters.page.hub.books");
  const tFilters = useTranslations("common.filters");
  const tSearch = useTranslations("common.collection.search");
  const headingId = useId();
  const searchRegionId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const focusesSearchOnOpenRef = useRef(false);
  const resultsRef = useRef<HTMLDivElement>(null);
  const [isSearchOpen, setSearchOpen] = useState(filters.query.length > 0);
  const [searchResetKey, setSearchResetKey] = useState(0);
  const counts = countCharacterBooksByImpression(appearances);
  const showsSearch = showsCharacterBooksSearch(appearances);
  const showsImpressionsFilter =
    counts.with > 0 || filters.impressions !== CHARACTER_BOOKS_LIST.noFilters.impressions;

  if (!showsSearch && isSearchOpen) {
    setSearchOpen(false);
  }

  const isSearchShown = showsSearch && isSearchOpen;
  const searchToggleLabel = isSearchOpen
    ? tBooks("filters.closeSearch")
    : tBooks("filters.openSearch");
  const shown = filterCharacterBooks({ appearances, filters });
  const hasSearch = filters.query.trim().length > 0;
  const hasImpressionsFilter = filters.impressions !== CHARACTER_BOOKS_LIST.noFilters.impressions;
  const hasCriteria = hasCharacterBooksCriteria(filters);
  const resultCounts: CollectionResultCounts = hasCriteria
    ? { baseTotal: appearances.length, filteredTotal: shown.length, loadedCount: shown.length }
    : {};

  function focusStableControl() {
    const focusTarget = isSearchShown ? searchInputRef.current : headingRef.current;
    focusTarget?.focus();
  }

  function clearAll() {
    setSearchResetKey((key) => key + 1);
    onFiltersChange(CHARACTER_BOOKS_LIST.noFilters);
    focusStableControl();
  }

  function clearSearch() {
    onFiltersChange({ ...filters, query: CHARACTER_BOOKS_LIST.noFilters.query });
    focusStableControl();
  }

  function openSearch() {
    focusesSearchOnOpenRef.current = true;
    setSearchOpen(true);
  }

  function closeSearch() {
    setSearchOpen(false);
    if (filters.query === CHARACTER_BOOKS_LIST.noFilters.query) return;
    onFiltersChange({ ...filters, query: CHARACTER_BOOKS_LIST.noFilters.query });
  }

  useEffect(() => {
    if (!isSearchOpen || !focusesSearchOnOpenRef.current) return;
    focusesSearchOnOpenRef.current = false;
    searchInputRef.current?.focus();
  }, [isSearchOpen]);

  useBookTabScrollAnchor({
    bookId: characterId,
    cardAttribute: "data-appearance-id",
    containerRef: resultsRef,
    criteriaKey: JSON.stringify(filters),
    isListRendered: shown.length > 0,
    memory: listMemory.scroll,
  });

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <DetailSectionHeader
        actions={
          <>
            {showsSearch ? (
              <TooltipHint label={searchToggleLabel}>
                <Button
                  aria-controls={isSearchOpen ? searchRegionId : undefined}
                  aria-expanded={isSearchOpen}
                  aria-label={searchToggleLabel}
                  className="aria-expanded:border-accent-border max-sm:touch-target"
                  onClick={isSearchOpen ? closeSearch : openSearch}
                  size="icon"
                  variant="secondary"
                >
                  <UiIcon name="search" size={16} />
                </Button>
              </TooltipHint>
            ) : null}
            <AddAppearanceButton onClick={onAddAppearance} />
          </>
        }
        description={t("appearancesCount", { count: appearances.length })}
        id={headingId}
        ref={headingRef}
        title={t("appearancesSection")}
      />

      <CollectionToolbar
        quickFilters={
          showsImpressionsFilter ? (
            <QuickFiltersRow>
              <ChipGroup
                label={tBooks("filters.impressions.label")}
                mode="single"
                onValueChange={(next) => {
                  const match = CHARACTER_BOOKS_IMPRESSION_FILTERS.find(
                    (filter) => filter === next,
                  );
                  if (match !== undefined) onFiltersChange({ ...filters, impressions: match });
                }}
                options={CHARACTER_BOOKS_IMPRESSION_FILTERS.map((filter) => ({
                  count: counts[filter],
                  label: tBooks(`filters.impressions.${filter}`),
                  value: filter,
                }))}
                size="sm"
                value={filters.impressions}
              />
            </QuickFiltersRow>
          ) : undefined
        }
        results={
          <CollectionResultsStatus
            action={
              hasSearch && hasImpressionsFilter ? (
                <ActiveFiltersClearAll onClick={clearAll}>
                  {tFilters("clearAll")}
                </ActiveFiltersClearAll>
              ) : undefined
            }
            counts={resultCounts}
            hasCriteria={hasCriteria}
            labels={{
              found: (count) => tBooks("results.found", { count }),
              foundPartial: ({ loaded, total }) =>
                tBooks("results.foundPartial", { loaded, total }),
              partial: ({ loaded, total }) => tBooks("results.partial", { loaded, total }),
              total: (count) => t("appearancesCount", { count }),
            }}
            status="ready"
          />
        }
        search={
          isSearchShown ? (
            <div id={searchRegionId}>
              <DebouncedSearchInput
                inputRef={searchInputRef}
                label={tBooks("filters.search")}
                onClear={() => onFiltersChange({ ...filters, query: "" })}
                onSearch={(query) => onFiltersChange({ ...filters, query })}
                placeholder={tBooks("filters.searchPlaceholder")}
                resetKey={searchResetKey}
                size="collection"
                value={filters.query}
              />
            </div>
          ) : undefined
        }
        variant="compact"
      />

      <div className="flex flex-col gap-3" ref={resultsRef}>
        {shown.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-8 text-center">
            <p aria-hidden className="font-medium text-foreground">
              {tBooks("noResults.title")}
            </p>
            <p className="text-sm text-muted-foreground">{tBooks("noResults.description")}</p>
            <Button
              onClick={hasImpressionsFilter ? clearAll : clearSearch}
              size="sm"
              variant="secondary"
            >
              {hasImpressionsFilter ? tFilters("clearAll") : tSearch("clear")}
            </Button>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {shown.map((appearance) => (
              <CharacterAppearanceRow
                appearance={appearance}
                key={appearance.bookId}
                onSelect={onSelect}
                variant="books-list"
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function CharacterBooksTabContent({
  appearances,
  characterId,
  characterName,
  exploreSummary,
  fallbackFocusRef,
  filters,
  layout,
  listMemory,
  onAddAppearance,
  onBack,
  onFiltersChange,
  onOpenBookContent,
  onSelect,
  onUnlinked,
  view,
}: CharacterBooksTabContentProps) {
  const t = useTranslations("characters.page");

  switch (view.kind) {
    case "detail":
      return (
        <div className="flex flex-col gap-4">
          {view.canReturn ? null : (
            <DetailSectionHeader
              actions={<AddAppearanceButton onClick={onAddAppearance} />}
              description={t("appearancesCount", { count: appearances.length })}
              title={t("appearancesSection")}
            />
          )}
          <CharacterBookAppearance
            appearance={view.appearance}
            bookSwitcher={
              layout === "wide" || appearances.length < 2 ? null : (
                <CharacterBookSwitcher
                  appearances={appearances}
                  currentBookId={view.appearance.bookId}
                  onSelect={onSelect}
                />
              )
            }
            characterId={characterId}
            characterName={characterName}
            exploreSummary={exploreSummary}
            fallbackFocusRef={fallbackFocusRef}
            key={view.appearance.bookId}
            onBack={view.canReturn ? onBack : null}
            onOpenBookContent={onOpenBookContent}
            onUnlinked={onUnlinked}
          />
        </div>
      );
    case "empty":
      return <CharacterBooksEmpty onAddAppearance={onAddAppearance} />;
    case "list":
      return (
        <CharacterBooksList
          appearances={appearances}
          characterId={characterId}
          filters={filters}
          listMemory={listMemory}
          onAddAppearance={onAddAppearance}
          onFiltersChange={onFiltersChange}
          onSelect={onSelect}
        />
      );
    case "missing":
      return <CharacterBooksRecovery onBack={view.canReturn ? onBack : null} />;
    default:
      return assertNever(view);
  }
}

function focusSelectorOf(request: CharacterBooksFocus): Nullable<string> {
  switch (request.kind) {
    case "detail":
      return "[data-book-appearance-heading]";
    case "list":
      return null;
    case "row":
      return `[data-appearance-row="${CSS.escape(request.bookId)}"]`;
    default:
      return assertNever(request);
  }
}
