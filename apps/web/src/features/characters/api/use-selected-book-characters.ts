import type { BookCharacterRosterItem } from "@app/shared";

import { PaginatedBookCharacterRosterSchema } from "@app/shared";
import { queryOptions, useQueryClient } from "@tanstack/react-query";

import type { BookCharactersControllerListParams } from "@/shared/api/generated/model";

import { canonicalIdSet } from "@/lib/query-keys";
import { bookCharactersControllerList } from "@/shared/api/generated/endpoints/characters/characters";

import type { BookCharactersPage } from "./use-book-characters";

import { characterKeys } from "./character-keys";

const SELECTED_ROSTER_PAGE_SIZE = 100;

type SelectedBookCharactersArgs = {
  bookId: string;
  characterIds: readonly string[];
};

export function useReadSelectedBookCharacters() {
  const queryClient = useQueryClient();

  return async (args: SelectedBookCharactersArgs): Promise<readonly BookCharacterRosterItem[]> => {
    if (args.characterIds.length === 0) return [];
    const page = await queryClient.fetchQuery({
      ...selectedBookCharactersQueryOptions(args),
      staleTime: 0,
    });
    return page.items;
  };
}

function selectedBookCharactersQueryOptions({ bookId, characterIds }: SelectedBookCharactersArgs) {
  const params: BookCharactersControllerListParams = {
    characterIds: canonicalIdSet(characterIds),
    pageNumber: 1,
    pageSize: SELECTED_ROSTER_PAGE_SIZE,
  };

  return queryOptions({
    queryFn: async ({ signal }): Promise<BookCharactersPage> =>
      PaginatedBookCharacterRosterSchema.parse(
        await bookCharactersControllerList(bookId, params, { signal }),
      ),
    queryKey: characterKeys.bookRoster(bookId, params),
  });
}
