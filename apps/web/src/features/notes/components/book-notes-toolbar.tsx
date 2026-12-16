"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { assertNever } from "@/lib/assert-never";

import type { NotesResults } from "../model/notes-results";
import type { NoteCharacterLabel } from "../model/notes-stable-facet-options";
import type { UseNotesArchiveQueryResult } from "../model/use-notes-archive-query";

import { useBookNotesFilterFacets } from "../api/use-book-notes-filter-facets";
import { useNotesFilterDraft } from "../hooks/use-notes-filter-draft";
import { notesAdvancedValues } from "../model/notes-archive-query";
import { NotesActiveFilters } from "./notes-active-filters";
import { NotesAdvancedFilters } from "./notes-advanced-filters";
import { NotesCollectionToolbar } from "./notes-collection-toolbar";

type BookNotesToolbarProps = {
  bookId: string;
  onClearAll: () => void;
  query: UseNotesArchiveQueryResult;
  results: NotesResults;
  searchInputRef?: RefObject<Nullable<HTMLInputElement>>;
  searchResetKey: number;
};

export function BookNotesToolbar({
  bookId,
  onClearAll,
  query,
  results,
  searchInputRef,
  searchResetKey,
}: BookNotesToolbarProps) {
  const t = useTranslations("notes");
  const { config, state } = query;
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

  return (
    <NotesCollectionToolbar
      activeFilters={
        <>
          {state.character.length > 0 ? (
            <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
              <UiIcon className="mt-px shrink-0" name="eye-off" size={12} />
              {t("archive.advancedFilters.fields.character.hint")}
            </p>
          ) : null}
          <NotesActiveFilters
            dimensions={config.dimensions}
            entries={query.activeFilters}
            facets={facets.applied.facets}
            facetsStatus={facets.applied.status}
            onClearAll={onClearAll}
            onRemove={query.removeFilter}
            resolveLabel={(entry) =>
              entry.dimension === "character"
                ? characterChipText(facets.characterLabel(entry.value))
                : undefined
            }
          />
        </>
      }
      filters={
        <NotesAdvancedFilters
          activeCount={query.activeDimensionCount}
          config={config}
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
      }
      onClearAll={onClearAll}
      query={query}
      quickCounts={{
        counts: facets.applied.quickCounts,
        pending: facets.applied.quickCountsPending,
      }}
      results={results}
      search={{
        inputRef: searchInputRef,
        label: t("bookTab.searchLabel"),
        placeholder: t("bookTab.searchPlaceholder"),
        resetKey: searchResetKey,
      }}
      variant="detail"
    />
  );
}
