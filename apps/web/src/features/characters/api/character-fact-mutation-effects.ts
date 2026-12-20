import type { QueryClient } from "@tanstack/react-query";

import { classifyMutationError, HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";

import { type CharacterFactsScope, characterKeys } from "./character-keys";

export function isCharacterFactGone(error: unknown): boolean {
  return isApiErrorStatus(error, HTTP_STATUS.notFound);
}

export async function refreshCharacterFacts(
  queryClient: QueryClient,
  { characterId }: { characterId: string },
): Promise<void> {
  void queryClient.invalidateQueries({ queryKey: characterKeys.exploreSummary(characterId) });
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

export function refreshCharacterFactsWhenOutcomeUnknown({
  characterId,
  error,
  queryClient,
}: {
  characterId: string;
  error: unknown;
  queryClient: QueryClient;
}): void {
  if (classifyMutationError(error).kind !== "unknown") return;
  void refreshCharacterFacts(queryClient, { characterId });
}
