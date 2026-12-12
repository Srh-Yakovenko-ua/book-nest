import type { Nullable } from "@app/shared";

import { useCharacterAggregateFactsInfinite } from "./use-character-aggregate-facts-infinite";

export type CharacterFactsSummary = ReturnType<typeof useCharacterAggregateFactsInfinite>;

export function factsTotalOf(facts: CharacterFactsSummary): Nullable<number> {
  return facts.data?.pages[0]?.totalCount ?? null;
}

export function useCharacterFactsSummary(characterId: string): CharacterFactsSummary {
  return useCharacterAggregateFactsInfinite({ bookId: null, characterId, q: "" });
}
