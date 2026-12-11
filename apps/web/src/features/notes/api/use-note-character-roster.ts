import type { BookCharacterRosterItem, Nullable } from "@app/shared";
import type { z } from "zod";

import { PaginatedBookCharacterRosterSchema } from "@app/shared";
import { skipToken, useInfiniteQuery } from "@tanstack/react-query";

import { characterKeys } from "@/features/characters/api/character-keys";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { resolveInfiniteSuggestions } from "@/lib/infinite-suggestions";
import { matchesAnyKeyPrefix } from "@/lib/query-keys";
import { bookCharactersControllerList } from "@/shared/api/generated/endpoints/characters/characters";
import { BookCharactersControllerListSort } from "@/shared/api/generated/model";

import type { NoteCharacterOption } from "../model/note-characters";

const NOTE_CHARACTER_ROSTER = {
  debounceMs: 300,
  minTermLength: 2,
  pageSize: 20,
  sort: BookCharactersControllerListSort.name,
} as const;

export type NoteCharacterRoster = {
  fetchNextPage: () => void;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isLoadMoreError: boolean;
  retry: () => void;
  state: NoteCharacterRosterState;
};

export type NoteCharacterRosterState =
  | { isStale: boolean; kind: "results"; options: readonly NoteCharacterOption[] }
  | { kind: "empty" }
  | { kind: "error" }
  | { kind: "hint" }
  | { kind: "idle" }
  | { kind: "loading" };

type RosterPage = z.infer<typeof PaginatedBookCharacterRosterSchema>;

export function useNoteCharacterRoster({
  bookId,
  enabled,
  search,
}: {
  bookId: Nullable<string>;
  enabled: boolean;
  search: string;
}): NoteCharacterRoster {
  const term = search.trim();
  const debouncedTerm = useDebouncedValue(term, NOTE_CHARACTER_ROSTER.debounceMs);
  const isHint = isHintTerm(term) || isHintTerm(debouncedTerm);
  const rosterBookId = bookId ?? "";

  const query = useInfiniteQuery({
    getNextPageParam: (lastPage: RosterPage) =>
      lastPage.page < lastPage.pagesCount ? lastPage.page + 1 : undefined,
    initialPageParam: 1,
    placeholderData: (previous, previousQuery) =>
      previousQuery !== undefined &&
      matchesAnyKeyPrefix(characterKeys.bookRosterInfiniteScope(rosterBookId))(previousQuery)
        ? previous
        : undefined,
    queryFn:
      bookId === null || !enabled || isHint
        ? skipToken
        : async ({ pageParam, signal }): Promise<RosterPage> =>
            PaginatedBookCharacterRosterSchema.parse(
              await bookCharactersControllerList(
                bookId,
                { ...rosterParams(debouncedTerm), pageNumber: pageParam },
                { signal },
              ),
            ),
    queryKey: characterKeys.bookRosterInfinite(rosterBookId, rosterParams(debouncedTerm)),
  });

  const options = toOptions(query.data?.pages.flatMap((page) => page.items) ?? []);
  const { isStale, status, ...pagination } = resolveInfiniteSuggestions({
    debouncedTerm,
    idle: toIdle({ bookId, enabled, isHint }),
    itemCount: options.length,
    query,
    term,
  });

  return {
    ...pagination,
    state: status === "results" ? { isStale, kind: "results", options } : { kind: status },
  };
}

function isHintTerm(term: string): boolean {
  return term.length > 0 && term.length < NOTE_CHARACTER_ROSTER.minTermLength;
}

function rosterParams(term: string) {
  return {
    pageSize: NOTE_CHARACTER_ROSTER.pageSize,
    sort: NOTE_CHARACTER_ROSTER.sort,
    ...(term === "" ? {} : { search: term }),
  };
}

function toIdle({
  bookId,
  enabled,
  isHint,
}: {
  bookId: Nullable<string>;
  enabled: boolean;
  isHint: boolean;
}): Nullable<"hint" | "idle"> {
  if (bookId === null || !enabled) return "idle";
  return isHint ? "hint" : null;
}

function toOptions(items: readonly BookCharacterRosterItem[]): NoteCharacterOption[] {
  const unique = new Map(items.map((item) => [item.characterId, item]));
  return [...unique.values()].map((item) => ({
    avatarUrl: (item.portrait ?? item.avatar)?.urls.thumb ?? null,
    id: item.characterId,
    name: item.displayName ?? item.name,
  }));
}
