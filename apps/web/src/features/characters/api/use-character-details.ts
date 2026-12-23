import type { CharacterDetailsView, CharacterRevealFieldKey } from "@app/shared";

import { CharacterDetailsViewSchema } from "@app/shared";
import { queryOptions, useQuery } from "@tanstack/react-query";

import type { CharactersControllerGetByIdParams } from "@/shared/api/generated/model";

import { charactersControllerGetById } from "@/shared/api/generated/endpoints/characters/characters";

import { characterKeys } from "./character-keys";

type CharacterDetailsKey = ReturnType<typeof characterKeys.details>;

type CharacterDetailsQueryArgs = {
  characterId: string;
  contextBookId?: string;
  revealFieldIds?: CharacterRevealFieldKey[];
};

type UseCharacterDetailsArgs = CharacterDetailsQueryArgs & {
  enabled?: boolean;
  keepsPreviousData?: boolean;
  maskedFallback?: CharacterDetailsView;
  refetchOnMount?: "always";
};

export function characterDetailsQueryOptions({
  characterId,
  contextBookId,
  revealFieldIds,
}: CharacterDetailsQueryArgs) {
  const params: CharactersControllerGetByIdParams = {
    ...(contextBookId === undefined ? {} : { contextBookId }),
    ...(revealFieldIds === undefined || revealFieldIds.length === 0 ? {} : { revealFieldIds }),
  };

  return queryOptions({
    queryFn: async ({ signal }): Promise<CharacterDetailsView> =>
      CharacterDetailsViewSchema.parse(
        await charactersControllerGetById(characterId, params, { signal }),
      ),
    queryKey: characterKeys.details(characterId, params),
  });
}

export function useCharacterDetails({
  enabled = true,
  keepsPreviousData = false,
  maskedFallback,
  refetchOnMount,
  ...args
}: UseCharacterDetailsArgs) {
  const options = characterDetailsQueryOptions(args);

  return useQuery({
    ...options,
    enabled,
    placeholderData: (previousData, previousQuery) =>
      keepsPreviousData &&
      previousQuery !== undefined &&
      keepsVisibilityScope({ next: options.queryKey, previous: previousQuery.queryKey })
        ? previousData
        : maskedFallback,
    ...(refetchOnMount === undefined ? {} : { refetchOnMount }),
  });
}

function keepsVisibilityScope({
  next,
  previous,
}: {
  next: CharacterDetailsKey;
  previous: CharacterDetailsKey;
}): boolean {
  const [, , previousCharacterId, previousParams] = previous;
  const [, , nextCharacterId, nextParams] = next;
  if (previousCharacterId !== nextCharacterId) return false;
  if (previousParams.contextBookId !== nextParams.contextBookId) return false;
  const nextRevealFieldIds = nextParams.revealFieldIds ?? [];
  return (previousParams.revealFieldIds ?? []).every((field) => nextRevealFieldIds.includes(field));
}
