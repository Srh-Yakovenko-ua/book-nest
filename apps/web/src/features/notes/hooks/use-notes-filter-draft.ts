"use client";

import type { FilterDraftController } from "@/hooks/use-filter-draft";

import { useFilterDraft } from "@/hooks/use-filter-draft";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";

import type { NotesAdvancedValues } from "../model/notes-archive-query";
import type { NotesHiddenSearch } from "../model/use-notes-archive-query";

import { NOTES_ARCHIVE } from "../model/notes-archive-query";

export type NotesFilterDraftValues = NotesAdvancedValues & { includeHiddenSearch?: boolean };

type UseNotesFilterDraftInput = {
  hiddenSearch?: NotesHiddenSearch;
  onApply: (values: NotesAdvancedValues) => void;
  scopeKey?: string;
  values: NotesAdvancedValues;
};

export function useNotesFilterDraft({
  hiddenSearch,
  onApply,
  scopeKey,
  values,
}: UseNotesFilterDraftInput): FilterDraftController<NotesFilterDraftValues> {
  return useFilterDraft<NotesFilterDraftValues>({
    committed:
      hiddenSearch === undefined
        ? values
        : { ...values, includeHiddenSearch: hiddenSearch.applied },
    defaults:
      hiddenSearch === undefined
        ? NOTES_ARCHIVE.emptyDimensions
        : { ...NOTES_ARCHIVE.emptyDimensions, includeHiddenSearch: false },
    isEqual: areFilterValuesEqual,
    onApply: ({ includeHiddenSearch, ...next }) => {
      if (!areFilterValuesEqual(next, values)) onApply(next);
      hiddenSearch?.setApplied(includeHiddenSearch ?? false);
    },
    scopeKey,
  });
}
