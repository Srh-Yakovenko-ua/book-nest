import type { QueryClient } from "@tanstack/react-query";

import { HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";

import { type CharacterFactsScope, characterKeys } from "./character-keys";

export function isCharacterFactGone(error: unknown): boolean {
  return isApiErrorStatus(error, HTTP_STATUS.notFound);
}

export async function refreshCharacterFacts(
  queryClient: QueryClient,
  { characterId }: { characterId: string },
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: characterKeys.factsCharacterScope(characterId) }),
    queryClient.invalidateQueries({
      queryKey: characterKeys.factsTotalCharacterScope(characterId),
    }),
    queryClient.invalidateQueries({ queryKey: characterKeys.deletionPreview(characterId) }),
  ]);
}

export async function refreshCharacterFactsWhenGone({
  error,
  queryClient,
  scope,
}: {
  error: unknown;
  queryClient: QueryClient;
  scope: CharacterFactsScope;
}): Promise<void> {
  if (!isCharacterFactGone(error)) return;
  await Promise.all([
    refreshCharacterFacts(queryClient, { characterId: scope.characterId }),
    queryClient.invalidateQueries({ queryKey: characterKeys.detailsScope(scope.characterId) }),
  ]);
}

export function resetReaderWindowCharacterFacts(queryClient: QueryClient): Promise<void> {
  return queryClient.resetQueries({ queryKey: characterKeys.allFactsScope() });
}
