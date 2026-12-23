import type { CharacterDetailsView } from "@app/shared";

import { CharacterDetailsViewSchema } from "@app/shared";
import { useQuery } from "@tanstack/react-query";

import { charactersControllerGetForEdit } from "@/shared/api/generated/endpoints/characters/characters";

import { characterKeys } from "./character-keys";

export function useCharacterOwnerEdit({
  characterId,
  enabled,
}: {
  characterId: string;
  enabled: boolean;
}) {
  return useQuery({
    enabled,
    gcTime: 0,
    queryFn: async ({ signal }): Promise<CharacterDetailsView> =>
      CharacterDetailsViewSchema.parse(
        await charactersControllerGetForEdit(characterId, { signal }),
      ),
    queryKey: characterKeys.ownerEdit(characterId),
    refetchOnMount: "always",
  });
}
