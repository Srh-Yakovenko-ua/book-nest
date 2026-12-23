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

export function characterChangeOf(input: UpdateCharacter): "renamed" | "updated" {
  return NOTE_VISIBLE_CHARACTER_FIELDS.some((field) => input[field] !== undefined)
    ? "renamed"
    : "updated";
}

export function useRefreshUpdatedCharacter() {
  const queryClient = useQueryClient();

  return ({ input }: Pick<UpdateCharacterVariables, "input">) => {
    void characterChangeEffects.charactersChanged(queryClient, {
      change: characterChangeOf(input),
    });
  };
}

export function useUpdateCharacter() {
  const refreshUpdatedCharacter = useRefreshUpdatedCharacter();

  return useMutation({
    mutationFn: async ({
      characterId,
      input,
    }: UpdateCharacterVariables): Promise<CharacterDetailsView> =>
      CharacterDetailsViewSchema.parse(await charactersControllerUpdateGlobal(characterId, input)),
    onSuccess: (_character, variables) => refreshUpdatedCharacter(variables),
  });
}
