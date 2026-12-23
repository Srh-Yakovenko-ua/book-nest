import { CharacterDetailsViewSchema } from "@app/shared";
import { useQueryClient } from "@tanstack/react-query";

import { charactersControllerGetForEdit } from "@/shared/api/generated/endpoints/characters/characters";

import { characterChangeEffects } from "./character-change-effects";

export function useConfirmCharacterInBook() {
  const queryClient = useQueryClient();

  return async ({
    bookId,
    characterId,
  }: {
    bookId: string;
    characterId: string;
  }): Promise<boolean> => {
    const { appearances } = CharacterDetailsViewSchema.parse(
      await charactersControllerGetForEdit(characterId),
    );
    if (!appearances.some((appearance) => appearance.bookId === bookId)) return false;
    void characterChangeEffects.charactersChanged(queryClient, { change: "createdInBook" });
    return true;
  };
}
