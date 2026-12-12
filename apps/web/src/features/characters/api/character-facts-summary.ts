import type { Nullable, PaginatedCharacterAggregateFacts } from "@app/shared";
import type { InfiniteData } from "@tanstack/react-query";

import { useQueryClient } from "@tanstack/react-query";

import { type CharacterAggregateFactsFilters, characterKeys } from "./character-keys";
import { useCharacterAggregateFactsInfinite } from "./use-character-aggregate-facts-infinite";

export type CharacterFactsSummary = ReturnType<typeof useCharacterAggregateFactsInfinite>;

const FACTS_SUMMARY_FILTERS = {
  bookId: null,
  q: "",
} as const satisfies CharacterAggregateFactsFilters;

export function factsTotalOf(facts: CharacterFactsSummary): Nullable<number> {
  return facts.data?.pages[0]?.totalCount ?? null;
}

export function useCharacterFactsSummary(characterId: string): CharacterFactsSummary {
  return useCharacterAggregateFactsInfinite({ ...FACTS_SUMMARY_FILTERS, characterId });
}

export function useFactsSummaryContains(characterId: string): (factId: string) => boolean {
  const queryClient = useQueryClient();

  return (factId) => {
    const cached = queryClient.getQueryData<InfiniteData<PaginatedCharacterAggregateFacts>>(
      characterKeys.factsAggregate(characterId, FACTS_SUMMARY_FILTERS),
    );
    return cached?.pages[0]?.items.some((fact) => fact.id === factId) ?? false;
  };
}
