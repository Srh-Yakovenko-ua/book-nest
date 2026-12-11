import type { CharacterDetailsView, UpdateCharacter } from "@app/shared";

import { CharacterDetailsViewSchema } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { charactersControllerUpdateGlobal } from "@/shared/api/generated/endpoints/characters/characters";

import { characterChangeEffects } from "./character-change-effects";

const NOTE_VISIBLE_CHARACTER_FIELDS = [
  "avatarMediaId",
  "name",
] as const satisfies readonly (keyof UpdateCharacter)[];

type UpdateCharacterVariables = {
  characterId: string;
  input: UpdateCharacter;
};

export function useUpdateCharacter() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      characterId,
      input,
    }: UpdateCharacterVariables): Promise<CharacterDetailsView> =>
      CharacterDetailsViewSchema.parse(await charactersControllerUpdateGlobal(characterId, input)),
    onSuccess: (_character, { input }) => {
      const touchesNoteCharacters = NOTE_VISIBLE_CHARACTER_FIELDS.some(
        (field) => input[field] !== undefined,
      );
      void characterChangeEffects.charactersChanged(queryClient, {
        change: touchesNoteCharacters ? "renamed" : "updated",
      });
    },
  });
}
