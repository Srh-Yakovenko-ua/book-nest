"use client";

import type { FilterDraftController } from "@/hooks/use-filter-draft";

import { useFilterDraft } from "@/hooks/use-filter-draft";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";

import type { NotesAdvancedValues } from "../model/notes-archive-query";

import { NOTES_ARCHIVE } from "../model/notes-archive-query";

type UseNotesFilterDraftInput = {
  onApply: (values: NotesAdvancedValues) => void;
  scopeKey?: string;
  values: NotesAdvancedValues;
};

export function useNotesFilterDraft({
  onApply,
  scopeKey,
  values,
}: UseNotesFilterDraftInput): FilterDraftController<NotesAdvancedValues> {
  return useFilterDraft<NotesAdvancedValues>({
    committed: values,
    defaults: NOTES_ARCHIVE.emptyDimensions,
    isEqual: areFilterValuesEqual,
    onApply: (next) => {
      if (!areFilterValuesEqual(next, values)) onApply(next);
    },
    scopeKey,
  });
}
