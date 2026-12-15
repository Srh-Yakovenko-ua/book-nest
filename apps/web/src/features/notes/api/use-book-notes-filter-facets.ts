import type { NoteQuickCounts, Nullable } from "@app/shared";
import type { UseQueryResult } from "@tanstack/react-query";

import { hashKey } from "@tanstack/react-query";

import type { FacetOptionsStatus } from "@/components/facet-multiselect";

import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { facetOptionsStatus } from "@/lib/filters/facet-options";

import type {
  NotesAdvancedValues,
  NotesArchiveState,
  NotesDatasetParams,
} from "../model/notes-archive-query";
import type {
  NoteCharacterLabel,
  NoteCharacterLabelStatus,
} from "../model/notes-stable-facet-options";
import type { NotesArchiveFacets } from "./use-notes-facets";

import {
  BOOK_NOTES_TAB,
  bookNotesFixedScope,
  toBookNotesDatasetParams,
} from "../model/book-notes-tab-query";
import { noteCharacterLabel } from "../model/notes-stable-facet-options";
import { notesKeys } from "./notes-keys";
import { useNotesFacets } from "./use-notes-facets";

type BookNotesFilterFacets = {
  applied: {
    facets: NotesArchiveFacets | undefined;
    quickCounts: NoteQuickCounts | undefined;
    quickCountsPending: boolean;
    status: FacetOptionsStatus;
  };
  characterLabel: (characterId: string) => NoteCharacterLabel;
  sheet: {
    countsKnown: boolean;
    facets: NotesArchiveFacets | undefined;
    onRetry: () => void;
    status: FacetOptionsStatus;
  };
};

type UseBookNotesFilterFacetsInput = {
  bookId: string;
  draft: Nullable<NotesAdvancedValues>;
  state: NotesArchiveState;
};

export function useBookNotesFilterFacets({
  bookId,
  draft,
  state,
}: UseBookNotesFilterFacetsInput): BookNotesFilterFacets {
  const appliedParams = toBookNotesDatasetParams(bookId, state);
  const applied = useNotesFacets("books", appliedParams);
  const debouncedDraft = useDebouncedValue(draft, BOOK_NOTES_TAB.draftFacetsDebounceMs);

  function paramsOf(values: NotesAdvancedValues): NotesDatasetParams {
    return toBookNotesDatasetParams(bookId, {
      ...state,
      category: values.category,
      character: values.character,
      customCategory: values.customCategory,
    });
  }

  const sheetParams = debouncedDraft === null ? appliedParams : paramsOf(debouncedDraft);
  const sheet = useNotesFacets("books", sheetParams, { enabled: draft !== null });
  const base = useNotesFacets("books", bookNotesFixedScope(bookId), {
    enabled: state.character.length > 0 || (draft?.character.length ?? 0) > 0,
  });

  const shown = draft === null ? applied : sheet;
  const countsKnown =
    draft !== null &&
    sameFacetsKey(sheetParams, paramsOf(draft)) &&
    sheet.isSuccess &&
    !sheet.isPlaceholderData;

  return {
    applied: {
      facets: applied.data,
      quickCounts: applied.isPlaceholderData ? undefined : applied.data?.quickCounts,
      quickCountsPending: applied.isPending || applied.isPlaceholderData,
      status: facetOptionsStatus(applied),
    },
    characterLabel: (characterId) =>
      noteCharacterLabel(characterId, {
        base: { options: base.data?.options.character, status: baseLabelStatus(base) },
        contextual: [
          ...(applied.data?.options.character ?? []),
          ...(sheet.data?.options.character ?? []),
        ],
      }),
    sheet: {
      countsKnown,
      facets: shown.data,
      onRetry: () => void shown.refetch(),
      status: facetOptionsStatus(shown),
    },
  };
}

function baseLabelStatus(base: UseQueryResult<NotesArchiveFacets>): NoteCharacterLabelStatus {
  if (base.isError) return "error";
  return base.isSuccess && !base.isPlaceholderData ? "success" : "loading";
}

function sameFacetsKey(left: NotesDatasetParams, right: NotesDatasetParams): boolean {
  return (
    hashKey(notesKeys.archiveFacets("books", left)) ===
    hashKey(notesKeys.archiveFacets("books", right))
  );
}
