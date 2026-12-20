import type { CharacterDetailsView } from "@app/shared";

import { CharacterDetailsViewSchema } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { charactersControllerRestore } from "@/shared/api/generated/endpoints/characters/characters";

import { characterChangeEffects } from "./character-change-effects";

export type RestoreCharacterInput = {
  characterId: string;
  expectedDeletedAt?: string;
};

export function useRestoreCharacter() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      characterId,
      expectedDeletedAt,
    }: RestoreCharacterInput): Promise<CharacterDetailsView> =>
      CharacterDetailsViewSchema.parse(
        await charactersControllerRestore(characterId, { expectedDeletedAt }),
      ),
    onSuccess: () => {
      void characterChangeEffects.charactersChanged(queryClient, { change: "restored" });
    },
  });
}
