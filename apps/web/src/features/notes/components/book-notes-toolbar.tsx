"use client";

import { useTranslations } from "next-intl";

import { ActiveFiltersClearAll } from "@/components/catalog/active-filters";
import { DebouncedSearchInput } from "@/components/debounced-search-input";
import { UiIcon } from "@/components/icons";
import { MobileSortSheet } from "@/components/ui/mobile-sort-sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { assertNever } from "@/lib/assert-never";

import type { NoteCharacterLabel } from "../model/notes-stable-facet-options";
import type { UseBookNotesTabQueryResult } from "../model/use-book-notes-tab-query";

import { useBookNotesFilterFacets } from "../api/use-book-notes-filter-facets";
import { useNotesFilterDraft } from "../hooks/use-notes-filter-draft";
import {
  BOOK_NOTES_TAB,
  BOOK_NOTES_TAB_CONFIG,
  toBookNotesTabSort,
} from "../model/book-notes-tab-query";
import {
  isNotesSearchCommittable,
  NOTES_ARCHIVE,
  notesAdvancedValues,
} from "../model/notes-archive-query";
import { NotesActiveFilters } from "./notes-active-filters";
import { NotesAdvancedFilters } from "./notes-advanced-filters";
import { NotesQuickChips } from "./notes-quick-chips";

type BookNotesToolbarProps = {
  bookId: string;
  query: UseBookNotesTabQueryResult;
};

export function BookNotesToolbar({ bookId, query }: BookNotesToolbarProps) {
  const t = useTranslations("notes");
  const tFilters = useTranslations("common.filters");
  const { state } = query;
  const filterDraft = useNotesFilterDraft({
    onApply: query.applyAdvanced,
    scopeKey: bookId,
    values: notesAdvancedValues(state),
  });
  const facets = useBookNotesFilterFacets({
    bookId,
    draft: filterDraft.open && filterDraft.isValid ? filterDraft.draft : null,
    state,
  });

  function characterText(label: NoteCharacterLabel): string {
    switch (label.kind) {
      case "loading":
        return t("archive.activeFilters.loading");
      case "name":
        return label.name;
      case "unavailable":
        return t("bookTab.characterUnavailable");
      case "unknown":
        return t("bookTab.characterUnknown");
      default:
        return assertNever(label);
    }
  }

  function characterChipText(label: NoteCharacterLabel): string {
    switch (label.kind) {
      case "loading":
      case "name":
        return t("archive.activeFilters.character", { name: characterText(label) });
      case "unavailable":
      case "unknown":
        return characterText(label);
      default:
        return assertNever(label);
    }
  }

  function renderActiveCriteria() {
    if (query.activeFilters.length > 0) {
      return (
        <NotesActiveFilters
          entries={query.activeFilters}
          externalChips={[]}
          facets={facets.applied.facets}
          facetsStatus={facets.applied.status}
          onClearAll={query.clearAll}
          onRemove={query.removeFilter}
          resolveLabel={(entry) =>
            entry.dimension === "character"
              ? characterChipText(facets.characterLabel(entry.value))
              : undefined
          }
        />
      );
    }
    if (state.filter === NOTES_ARCHIVE.filterDefault) return null;
    return (
      <div className="flex flex-wrap items-center gap-2">
        <ActiveFiltersClearAll onClick={query.clearAll}>
          {tFilters("clearAll")}
        </ActiveFiltersClearAll>
      </div>
    );
  }

  return (
    <div className="@container flex flex-col gap-3">
      <div className="flex flex-col gap-3 @xl:flex-row @xl:items-center">
        <div className="min-w-0 @xl:flex-1">
          <DebouncedSearchInput
            clearLabel={t("archive.toolbar.searchClear")}
            isCommittable={(value) => isNotesSearchCommittable(BOOK_NOTES_TAB.searchRule, value)}
            label={t("bookTab.searchLabel")}
            onClear={() => query.setSearch("")}
            onSearch={query.setSearch}
            placeholder={t("bookTab.searchPlaceholder")}
            value={state.q}
          />
        </div>

        <div className="flex items-center gap-1.5 sm:gap-3">
          <BookNotesSort query={query} />
          <NotesAdvancedFilters
            activeCount={query.activeDimensionCount}
            config={BOOK_NOTES_TAB_CONFIG}
            description={t("bookTab.filtersDescription")}
            facets={{
              characterLabel: (characterId) => characterText(facets.characterLabel(characterId)),
              countsKnown: facets.sheet.countsKnown,
              data: facets.sheet.facets,
              onRetry: facets.sheet.onRetry,
              status: facets.sheet.status,
            }}
            filterDraft={filterDraft}
          />
        </div>
      </div>

      <NotesQuickChips
        counts={facets.applied.quickCounts}
        countsPending={facets.applied.quickCountsPending}
        onChange={query.setFilter}
        value={state.filter}
      />

      {state.character.length > 0 ? (
        <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <UiIcon className="mt-px shrink-0" name="eye-off" size={12} />
          {t("archive.advancedFilters.fields.character.hint")}
        </p>
      ) : null}

      {renderActiveCriteria()}
    </div>
  );
}

function BookNotesSort({ query }: Pick<BookNotesToolbarProps, "query">) {
  const t = useTranslations("notes.archive");
  const tCommon = useTranslations("common");
  const sort = toBookNotesTabSort(query.state.sort);

  return (
    <>
      <MobileSortSheet
        className="min-w-0 flex-1 sm:hidden"
        closeLabel={t("sortMobile.close")}
        description={t("sortMobile.description")}
        groups={[
          {
            key: "sort",
            options: BOOK_NOTES_TAB.sortOptions.map((value) => ({
              label: t(`sort.${value}`),
              value,
            })),
          },
        ]}
        id="book-notes-sort"
        label={t("toolbar.sortLabel")}
        onChange={query.setSort}
        title={t("sortMobile.title")}
        triggerLabel={t(`sortMobile.trigger.${sort}`)}
        value={sort}
      />

      <div className="hidden w-56 sm:block">
        <Select onValueChange={query.setSort} value={sort}>
          <SelectTrigger
            aria-label={t("toolbar.sortLabel")}
            className="w-full data-[size=default]:h-10"
            clearLabel={tCommon("clear")}
            isClearable={sort !== BOOK_NOTES_TAB.sortDefault}
            onClear={() => query.setSort(BOOK_NOTES_TAB.sortDefault)}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {BOOK_NOTES_TAB.sortOptions.map((option) => (
              <SelectItem key={option} value={option}>
                {t(`sort.${option}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </>
  );
}
