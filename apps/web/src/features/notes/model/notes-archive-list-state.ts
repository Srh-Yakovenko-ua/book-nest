import type { NoteFilter, NoteView } from "@app/shared";

import type {
  ContentActivity,
  ContentBase,
  ContentQuerySource,
  EmptyReason,
  PresenceEvidence,
  ResolvedContentState,
} from "@/lib/content-state";
import type { EmptyStateEntry } from "@/lib/empty-states";
import type { InfiniteScrollState } from "@/lib/infinite-scroll-state";

import { assertNever } from "@/lib/assert-never";
import { resolveContentState, toContentRequest } from "@/lib/content-state";

export type NotesArchiveContentState = {
  content: ResolvedContentState;
  state: NotesArchiveListState;
};

export type NotesArchiveEmptyCopy = Partial<Record<NotesArchiveEmptyReason, EmptyStateEntry>>;

export type NotesArchiveEmptyReason =
  "combined" | "filters" | "library" | "search" | "spoilerCharacters";

export type NotesArchiveListSnapshot = ContentQuerySource & {
  data: undefined | { pages: { items: NoteView[] }[] };
};

export type NotesArchiveListState =
  | { isRefreshing: boolean; kind: "ready"; nextPage: InfiniteScrollState; notes: NoteView[] }
  | { kind: "empty"; reason: NotesArchiveEmptyReason }
  | { kind: "error" }
  | { kind: "loading" };

type NotesArchiveContentStateInput = {
  base: PresenceEvidence;
  context?: PresenceEvidence;
  criteria: { hasFilters: boolean; hasSearch: boolean };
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

export function notesArchiveContentState({
  base,
  context,
  criteria,
  hidesSpoilersByCharacter,
  list,
}: NotesArchiveContentStateInput): NotesArchiveContentState {
  const notes = (list.data?.pages ?? []).flatMap((page) => page.items);
  const content = resolveContentState({
    base,
    context,
    criteria,
    loadedCount: list.data === undefined ? undefined : notes.length,
    pageCount: list.data?.pages.length,
    request: toContentRequest(list),
  });

  return {
    content,
    state: archiveListState({
      activity: content.activity,
      base: content.base,
      hidesSpoilersByCharacter,
      notes,
    }),
  };
}

function archiveEmptyReason({
  hidesSpoilersByCharacter,
  reason,
}: {
  hidesSpoilersByCharacter: boolean;
  reason: EmptyReason;
}): NotesArchiveEmptyReason {
  switch (reason) {
    case "combined":
    case "filters":
    case "search":
      return hidesSpoilersByCharacter ? "spoilerCharacters" : reason;
    case "contextual":
    case "initial":
    case "neutral":
      return "library";
    default:
      return assertNever(reason);
  }
}

function archiveListState({
  activity,
  base,
  hidesSpoilersByCharacter,
  notes,
}: {
  activity: ContentActivity;
  base: ContentBase;
  hidesSpoilersByCharacter: boolean;
  notes: NoteView[];
}): NotesArchiveListState {
  switch (base.kind) {
    case "empty":
      return {
        kind: "empty",
        reason: archiveEmptyReason({ hidesSpoilersByCharacter, reason: base.reason }),
      };
    case "error":
    case "restricted":
    case "unavailable":
      return { kind: "error" };
    case "loading":
      return { kind: "loading" };
    case "ready":
      return {
        isRefreshing: activity.update === "updating-criteria",
        kind: "ready",
        nextPage: activity.pagination,
        notes,
      };
    default:
      return assertNever(base);
  }
}
