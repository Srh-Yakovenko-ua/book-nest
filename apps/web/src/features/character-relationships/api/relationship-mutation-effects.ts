import type { QueryClient } from "@tanstack/react-query";

import { characterKeys } from "@/features/characters/api/character-keys";
import { classifyMutationError } from "@/lib/api-errors";

import { isRelationshipGone } from "../model/relationship-save-error";
import { relationshipKeys } from "./relationship-keys";

export async function refreshRelationshipGraphs(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: relationshipKeys.graphScope }),
    queryClient.invalidateQueries({ queryKey: relationshipKeys.workspaceScope }),
  ]);
}

export async function refreshRelationships(queryClient: QueryClient): Promise<void> {
  void queryClient.invalidateQueries({ queryKey: characterKeys.exploreSummaryScope() });
  await queryClient.invalidateQueries({ queryKey: relationshipKeys.all });
}

export async function refreshRelationshipsAndDictionaries(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    refreshRelationships(queryClient),
    queryClient.resetQueries({ queryKey: relationshipKeys.dictionaries.customTypes }),
    queryClient.resetQueries({ queryKey: relationshipKeys.dictionaries.roleSuggestions }),
  ]);
}

export async function refreshRelationshipsWhenGone({
  error,
  queryClient,
}: {
  error: unknown;
  queryClient: QueryClient;
}): Promise<void> {
  if (!isRelationshipGone(error)) return;
  await refreshRelationships(queryClient);
}

export function refreshRelationshipsWhenOutcomeUnknown({
  error,
  queryClient,
}: {
  error: unknown;
  queryClient: QueryClient;
}): void {
  if (classifyMutationError(error).kind !== "unknown") return;
  void refreshRelationships(queryClient);
}

export async function resetRelationshipReaderViews(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.resetQueries({ queryKey: relationshipKeys.all }),
    queryClient.resetQueries({ queryKey: characterKeys.exploreSummaryScope() }),
    queryClient.resetQueries({ queryKey: characterKeys.allBookSummariesScope() }),
  ]);
}
