import { useQueryClient } from "@tanstack/react-query";
import { compareDesc } from "date-fns";

import type { FacetOption } from "@/components/facet-multiselect";

import type { NotesArchiveScope, NotesFacetDimension } from "../model/notes-archive-config";
import type { NotesDatasetParams } from "../model/notes-archive-query";
import type { NotesArchiveFacets } from "./use-notes-facets";

import { notesKeys, sharesNotesReadScope } from "./notes-keys";

type NotesFacetsStableOptions = Record<NotesFacetDimension, FacetOption[]>;

export function useNotesFacetsStableOptions(
  scope: NotesArchiveScope,
  params: NotesDatasetParams,
): NotesFacetsStableOptions {
  const queryClient = useQueryClient();
  const currentKey = notesKeys.archiveFacets(scope, params);
  const sameReadScope = queryClient
    .getQueryCache()
    .findAll({ queryKey: notesKeys.archivePart(scope, "facets") })
    .filter(({ queryKey }) => sharesNotesReadScope({ next: currentKey, previous: queryKey }))
    .sort((left, right) => compareDesc(left.state.dataUpdatedAt, right.state.dataUpdatedAt))
    .flatMap(({ queryKey }) => {
      const data = queryClient.getQueryData<NotesArchiveFacets>(queryKey);
      return data === undefined ? [] : [data.options];
    });

  function labelsOf(dimension: NotesFacetDimension): FacetOption[] {
    const labelByValue = new Map<string, string>();
    for (const { label, value } of sameReadScope.flatMap((options) => options[dimension])) {
      if (!labelByValue.has(value)) labelByValue.set(value, label);
    }
    return [...labelByValue].map(([value, label]) => ({ label, value }));
  }

  return {
    author: labelsOf("author"),
    book: labelsOf("book"),
    character: labelsOf("character"),
    genre: labelsOf("genre"),
    series: labelsOf("series"),
  };
}
