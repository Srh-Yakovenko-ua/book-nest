"use client";

import type { BookCharacterImportance, BookCharacterSummaryView } from "@app/shared";

import { BOOK_CHARACTER_UNSPECIFIED } from "@app/shared";
import { useTranslations } from "next-intl";

import { FilterSection } from "@/components/filters/filter-section";
import { FilterSheet } from "@/components/filters/filter-sheet";
import { ChipGroup } from "@/components/ui/chip-group";
import { useFilterDraft } from "@/hooks/use-filter-draft";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";

import type { CharactersRosterState } from "../model/characters-roster-query";
import type { UseCharactersRosterQueryResult } from "../model/use-characters-roster-query";

import { BOOK_CHARACTER_IMPORTANCE } from "../model/character-options";

type CharactersRosterAdvancedFilters = Pick<CharactersRosterState, "characterImportance">;

type CharactersRosterFiltersProps = {
  roster: UseCharactersRosterQueryResult;
  summary: BookCharacterSummaryView | undefined;
  summaryPending: boolean;
};

const ROSTER_ADVANCED_EMPTY = {
  characterImportance: [],
} satisfies CharactersRosterAdvancedFilters;

export function CharactersRosterFilters({
  roster,
  summary,
  summaryPending,
}: CharactersRosterFiltersProps) {
  const t = useTranslations("characters.toolbar");
  const tImportance = useTranslations("characters.importance");
  const filterDraft = useFilterDraft<CharactersRosterAdvancedFilters>({
    committed: { characterImportance: roster.state.characterImportance },
    defaults: ROSTER_ADVANCED_EMPTY,
    isEqual: areFilterValuesEqual,
    onApply: (draft) => roster.setImportance(draft.characterImportance),
  });

  return (
    <FilterSheet
      activeCount={roster.activeAdvancedCount}
      canApply={filterDraft.canApply}
      canReset={filterDraft.canReset}
      description={t("filtersDescription")}
      onApply={filterDraft.applyDraft}
      onOpenChange={filterDraft.changeOpen}
      onReset={filterDraft.resetDraft}
      open={filterDraft.open}
    >
      <FilterSection title={t("importance")}>
        <ChipGroup
          countsPending={summaryPending}
          mode="multi"
          onValueChange={(next) =>
            filterDraft.patchDraft({
              characterImportance: BOOK_CHARACTER_IMPORTANCE.options.filter((option) =>
                next.includes(option),
              ),
            })
          }
          options={BOOK_CHARACTER_IMPORTANCE.options.map((importance) => ({
            count: summary === undefined ? undefined : importanceCount({ importance, summary }),
            label: tImportance(importance),
            value: importance,
          }))}
          size="sm"
          value={filterDraft.draft.characterImportance}
        />
      </FilterSection>
    </FilterSheet>
  );
}

function importanceCount({
  importance,
  summary,
}: {
  importance: BookCharacterImportance;
  summary: BookCharacterSummaryView;
}): number {
  if (importance !== BOOK_CHARACTER_UNSPECIFIED.importance) {
    return summary.byImportance[importance];
  }

  const explicitTotal = Object.values(summary.byImportance).reduce(
    (total, count) => total + count,
    0,
  );
  return Math.max(0, summary.totalVisibleCharacters - explicitTotal);
}
