import {
  CHARACTER_FACTS_PAGE_SIZE,
  type PaginatedCharacterAggregateFacts,
  PaginatedCharacterAggregateFactsSchema,
} from "@app/shared";
import { useInfiniteQuery } from "@tanstack/react-query";

import { characterAggregateFactsControllerList } from "@/shared/api/generated/endpoints/characters/characters";

import { toCharacterFactsSearch } from "../model/character-details-query";
import { type CharacterAggregateFactsFilters, characterKeys } from "./character-keys";

export function useCharacterAggregateFactsInfinite({
  bookId,
  characterId,
  q,
}: CharacterAggregateFactsFilters & { characterId: string }) {
  const search = toCharacterFactsSearch(q);

  return useInfiniteQuery({
    getNextPageParam: (lastPage: PaginatedCharacterAggregateFacts) =>
      lastPage.page < lastPage.pagesCount ? lastPage.page + 1 : undefined,
    initialPageParam: 1,
    queryFn: async ({ pageParam, signal }): Promise<PaginatedCharacterAggregateFacts> =>
      PaginatedCharacterAggregateFactsSchema.parse(
        await characterAggregateFactsControllerList(
          characterId,
          {
            pageNumber: pageParam,
            pageSize: CHARACTER_FACTS_PAGE_SIZE,
            ...(bookId === null ? {} : { bookId }),
            ...(search === "" ? {} : { q: search }),
          },
          { signal },
        ),
      ),
    queryKey: characterKeys.factsAggregate(characterId, { bookId, q: search }),
  });
}
