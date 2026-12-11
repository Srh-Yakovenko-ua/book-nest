import type { NoteFilter, NoteView } from "@app/shared";

import type { InfiniteScrollState } from "@/hooks/use-infinite-scroll-sentinel";
import type { EmptyStateEntry } from "@/lib/empty-states";

import { infiniteScrollStateOf } from "@/hooks/use-infinite-scroll-sentinel";

export type NotesArchiveEmptyCopy = Partial<Record<NotesArchiveEmptyReason, EmptyStateEntry>>;

export type NotesArchiveEmptyReason = "filters" | "library" | "search" | "spoilerCharacters";

export type NotesArchiveListSnapshot = {
  data: undefined | { pages: { items: NoteView[] }[] };
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  isPending: boolean;
  isPlaceholderData: boolean;
};

export type NotesArchiveListState =
  | { isRefreshing: boolean; kind: "ready"; nextPage: InfiniteScrollState; notes: NoteView[] }
  | { kind: "empty"; reason: NotesArchiveEmptyReason }
  | { kind: "error" }
  | { kind: "loading" };

type NotesArchiveListStateInput = {
  hasActiveFilters: boolean;
  hasActiveSearch: boolean;
  hidesSpoilersByCharacter: boolean;
  list: NotesArchiveListSnapshot;
};

export function hidesSpoilersByCharacter({
  character,
  filter,
}: {
  character?: readonly string[];
  filter: NoteFilter;
}): boolean {
  return filter === "with_spoiler" && (character?.length ?? 0) > 0;
}

export function notesArchiveListState({
  hasActiveFilters,
  hasActiveSearch,
  hidesSpoilersByCharacter,
  list,
}: NotesArchiveListStateInput): NotesArchiveListState {
  if (list.data === undefined) return list.isPending ? { kind: "loading" } : { kind: "error" };

  const notes = list.data.pages.flatMap((page) => page.items);

  if (notes.length === 0) {
    if (list.isPlaceholderData) return { kind: "loading" };
    return {
      kind: "empty",
      reason: emptyReason({ hasActiveFilters, hasActiveSearch, hidesSpoilersByCharacter }),
    };
  }

  return {
    isRefreshing: list.isPlaceholderData,
    kind: "ready",
    nextPage: infiniteScrollStateOf(list),
    notes,
  };
}

function emptyReason({
  hasActiveFilters,
  hasActiveSearch,
  hidesSpoilersByCharacter,
}: Omit<NotesArchiveListStateInput, "list">): NotesArchiveEmptyReason {
  if (hidesSpoilersByCharacter) return "spoilerCharacters";
  if (hasActiveSearch) return "search";
  if (hasActiveFilters) return "filters";
  return "library";
}
