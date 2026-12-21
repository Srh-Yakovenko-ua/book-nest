import type { QueryClient } from "@tanstack/react-query";

import type { QueryKeyMatcher } from "@/lib/query-keys";

import { relationshipKeys } from "@/features/character-relationships/api/relationship-keys";
import { refreshRelationshipGraphs } from "@/features/character-relationships/api/relationship-mutation-effects";
import { seriesKeys } from "@/features/series/api/series-keys";
import { matchesAnyKeyPrefix } from "@/lib/query-keys";

import { characterKeys } from "./character-keys";

const matchesIdentityView = matchesAnyKeyPrefix(
  characterKeys.all,
  relationshipKeys.all,
  seriesKeys.allCharactersScope(),
);

export function invalidateCharacterFavoriteViews(
  queryClient: QueryClient,
  { characterId }: { characterId: string },
): void {
  void queryClient.invalidateQueries({ queryKey: characterKeys.searchScope() });
  void queryClient.invalidateQueries({ queryKey: characterKeys.allBookRostersScope() });
  void queryClient.invalidateQueries({ queryKey: characterKeys.allBookSummariesScope() });
  void queryClient.invalidateQueries({ queryKey: characterKeys.detailsScope(characterId) });
  void queryClient.invalidateQueries({ queryKey: characterKeys.overview() });
  void queryClient.invalidateQueries({ queryKey: characterKeys.facetsScope() });
  void refreshRelationshipGraphs(queryClient);
}

export function invalidateCharacterIdentityViews(
  queryClient: QueryClient,
  { keep = [] }: { keep?: readonly QueryKeyMatcher[] } = {},
): void {
  void queryClient.invalidateQueries({
    predicate: (query) => matchesIdentityView(query) && !keep.some((kept) => kept(query)),
  });
}
