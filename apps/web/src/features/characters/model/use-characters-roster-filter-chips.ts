"use client";

import type { BookCharacterImportance } from "@app/shared";

import { useTranslations } from "next-intl";

import type { ActiveFilterChip } from "@/components/catalog/active-filters";

import type { CharactersRosterState } from "./characters-roster-query";

type UseCharactersRosterFilterChipsOptions = {
  onImportanceChange: (value: readonly BookCharacterImportance[]) => void;
  state: CharactersRosterState;
};

export function useCharactersRosterFilterChips({
  onImportanceChange,
  state,
}: UseCharactersRosterFilterChipsOptions): ActiveFilterChip[] {
  const t = useTranslations("characters.activeFilters");
  const tImportance = useTranslations("characters.importance");

  return state.characterImportance.map((value) => ({
    key: `characterImportance:${value}`,
    label: t("importance", { label: tImportance(value) }),
    onRemove: () => onImportanceChange(state.characterImportance.filter((item) => item !== value)),
  }));
}
