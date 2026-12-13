"use client";

import type { BookCharacterView, Nullable } from "@app/shared";
import type { ReactNode, RefObject } from "react";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";

import { DebouncedSearchInput } from "@/components/debounced-search-input";
import { DetailSectionHeader } from "@/components/detail-section-header";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { assertNever } from "@/lib/assert-never";

import type { CharacterBooksFilters, CharacterBooksTabView } from "../model/character-books-tab";
import type { CharacterExploreSummaryQuery } from "../model/character-explore-state";
import type { CharacterScopedTab } from "../model/character-routes";

import {
  CHARACTER_BOOKS_LIST,
  filterCharacterBooks,
  hasVisibleImpression,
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
import { CharacterBooksRecovery } from "./character-books-recovery";

type BooksTabFocus = { bookId: string; kind: "row" } | { kind: "detail" };

type CharacterBooksListProps = {
  appearances: BookCharacterView[];
  filters: CharacterBooksFilters;
  onAddAppearance: () => void;
  onFiltersChange: (next: CharacterBooksFilters) => void;
  onSelect: (bookId: string) => void;
};

type CharacterBooksTabContentProps = CharacterBooksListProps &
  CharacterBooksTabProps & {
    onBack: () => void;
    onUnlinked: () => void;
    view: CharacterBooksTabView;
  };

type CharacterBooksTabProps = {
  appearances: BookCharacterView[];
  characterId: string;
  exploreSummary: CharacterExploreSummaryQuery;
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
  onOpenBookContent: (content: { bookId: string; tab: CharacterScopedTab }) => void;
  renderAddMenu: (appearance: BookCharacterView) => ReactNode;
};

export function CharacterBooksTab({
  appearances,
  characterId,
  exploreSummary,
  fallbackFocusRef,
  onOpenBookContent,
  renderAddMenu,
}: CharacterBooksTabProps) {
  const [selectedBookId, setSelectedBookId] = useCharacterBookSelection();
  const [query, setQuery] = useState<string>(CHARACTER_BOOKS_LIST.noFilters.query);
  const [withImpressions, setWithImpressions] = useCharacterBooksImpressionsFilter();
  const [isAddOpen, setAddOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const focusRequest = useRef<Nullable<BooksTabFocus>>(null);
  const view = resolveCharacterBooksTabView({ appearances, selectedBookId });

  useEffect(() => {
    const request = focusRequest.current;
    if (request === null) return;
    focusRequest.current = null;
    const target = containerRef.current?.querySelector<HTMLElement>(focusSelectorOf(request));
    (target ?? fallbackFocusRef.current)?.focus({ preventScroll: true });
  }, [fallbackFocusRef, selectedBookId]);

  function changeFilters(next: CharacterBooksFilters) {
    setQuery(next.query);
    void setWithImpressions(next.withImpressions ? true : null);
  }

  function selectBook(bookId: string) {
    focusRequest.current = { kind: "detail" };
    void setSelectedBookId(bookId);
  }

  function returnToList() {
    focusRequest.current = selectedBookId === null ? null : { bookId: selectedBookId, kind: "row" };
    void setSelectedBookId(null);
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
        exploreSummary={exploreSummary}
        fallbackFocusRef={fallbackFocusRef}
        filters={{ query, withImpressions }}
        onAddAppearance={() => setAddOpen(true)}
        onBack={returnToList}
        onFiltersChange={changeFilters}
        onOpenBookContent={onOpenBookContent}
        onSelect={selectBook}
        onUnlinked={returnAfterUnlink}
        renderAddMenu={renderAddMenu}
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
    <Button aria-haspopup="dialog" onClick={onClick}>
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
  filters,
  onAddAppearance,
  onFiltersChange,
  onSelect,
}: CharacterBooksListProps) {
  const t = useTranslations("characters.page");
  const tBooks = useTranslations("characters.page.hub.books");
  const headingId = useId();
  const switchId = useId();
  const impressionsCount = appearances.filter(hasVisibleImpression).length;
  const showsSearch = showsCharacterBooksSearch(appearances);
  const showsImpressionsFilter = impressionsCount > 0 || filters.withImpressions;
  const shown = filterCharacterBooks({
    appearances,
    filters: showsSearch ? filters : { ...filters, query: "" },
  });

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <DetailSectionHeader
        actions={<AddAppearanceButton onClick={onAddAppearance} />}
        description={t("appearancesCount", { count: appearances.length })}
        id={headingId}
        title={t("appearancesSection")}
      />

      {showsSearch || showsImpressionsFilter ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          {showsSearch ? (
            <div className="min-w-0 flex-1">
              <DebouncedSearchInput
                clearLabel={tBooks("filters.clearSearch")}
                label={tBooks("filters.search")}
                onClear={() => onFiltersChange({ ...filters, query: "" })}
                onSearch={(query) => onFiltersChange({ ...filters, query })}
                placeholder={tBooks("filters.searchPlaceholder")}
                value={filters.query}
              />
            </div>
          ) : null}
          {showsImpressionsFilter ? (
            <div className="flex items-center gap-2">
              <Switch
                checked={filters.withImpressions}
                id={switchId}
                onCheckedChange={(withImpressions) =>
                  onFiltersChange({ ...filters, withImpressions })
                }
              />
              <Label className="cursor-pointer" htmlFor={switchId}>
                {tBooks("filters.withImpressions", { count: impressionsCount })}
              </Label>
            </div>
          ) : null}
        </div>
      ) : null}

      {shown.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-8 text-center">
          <p className="font-medium text-foreground">{tBooks("noResults.title")}</p>
          <p className="text-sm text-muted-foreground">{tBooks("noResults.description")}</p>
          <Button
            onClick={() => onFiltersChange(CHARACTER_BOOKS_LIST.noFilters)}
            size="sm"
            variant="secondary"
          >
            {tBooks("noResults.reset")}
          </Button>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {shown.map((appearance) => (
            <CharacterAppearanceRow
              appearance={appearance}
              isActive={false}
              key={appearance.bookId}
              onSelect={onSelect}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function CharacterBooksTabContent({
  appearances,
  characterId,
  exploreSummary,
  fallbackFocusRef,
  filters,
  onAddAppearance,
  onBack,
  onFiltersChange,
  onOpenBookContent,
  onSelect,
  onUnlinked,
  renderAddMenu,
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
            characterId={characterId}
            exploreSummary={exploreSummary}
            fallbackFocusRef={fallbackFocusRef}
            key={view.appearance.bookId}
            onBack={view.canReturn ? onBack : null}
            onOpenBookContent={onOpenBookContent}
            onUnlinked={onUnlinked}
            renderAddMenu={renderAddMenu}
          />
        </div>
      );
    case "empty":
      return <CharacterBooksEmpty onAddAppearance={onAddAppearance} />;
    case "list":
      return (
        <CharacterBooksList
          appearances={appearances}
          filters={filters}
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

function focusSelectorOf(request: BooksTabFocus): string {
  switch (request.kind) {
    case "detail":
      return "[data-book-appearance-heading]";
    case "row":
      return `[data-appearance-row="${CSS.escape(request.bookId)}"]`;
    default:
      return assertNever(request);
  }
}
