"use client";

import type { ActiveFilterChip } from "@/components/catalog/active-filters";
import type { FilterDraftController } from "@/hooks/use-filter-draft";

import { useFilterDraft } from "@/hooks/use-filter-draft";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";

import type { NotesAdvancedValues } from "../model/notes-archive-query";

import { NOTES_ARCHIVE } from "../model/notes-archive-query";

export type NotesFilterDraft = NotesAdvancedValues & { keptExternalChips: string[] };

type UseNotesFilterDraftInput = {
  externalChips?: readonly ActiveFilterChip[];
  onApply: (values: NotesAdvancedValues) => void;
  scopeKey?: string;
  values: NotesAdvancedValues;
};

const NOTES_FILTER_DRAFT_DEFAULTS: NotesFilterDraft = {
  ...NOTES_ARCHIVE.emptyDimensions,
  keptExternalChips: [],
};

export function useNotesFilterDraft({
  externalChips = [],
  onApply,
  scopeKey,
  values,
}: UseNotesFilterDraftInput): FilterDraftController<NotesFilterDraft> {
  return useFilterDraft<NotesFilterDraft>({
    committed: { ...values, keptExternalChips: externalChips.map((chip) => chip.key) },
    defaults: NOTES_FILTER_DRAFT_DEFAULTS,
    isEqual: areFilterValuesEqual,
    onApply: ({ keptExternalChips, ...next }) => {
      if (!areFilterValuesEqual(next, values)) onApply(next);
      for (const chip of externalChips) {
        if (!keptExternalChips.includes(chip.key)) chip.onRemove();
      }
    },
    scopeKey,
  });
}
