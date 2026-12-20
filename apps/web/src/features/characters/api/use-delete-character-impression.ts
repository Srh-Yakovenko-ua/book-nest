import type { CharacterDetailsView } from "@app/shared";

import { CharacterDetailsViewSchema } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { bookCharactersControllerUpdateInBook } from "@/shared/api/generated/endpoints/characters/characters";

import { CLEARED_CHARACTER_IMPRESSION } from "../model/character-impression-form";
import { characterChangeEffects } from "./character-change-effects";

type DeleteCharacterImpressionVariables = {
  bookId: string;
  characterId: string;
};

export function useDeleteCharacterImpression() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      bookId,
      characterId,
    }: DeleteCharacterImpressionVariables): Promise<CharacterDetailsView> =>
      CharacterDetailsViewSchema.parse(
        await bookCharactersControllerUpdateInBook(
          bookId,
          characterId,
          CLEARED_CHARACTER_IMPRESSION,
        ),
      ),
    onError: (error, { bookId }) => {
      void characterChangeEffects.charactersChangedWhenOutcomeUnknown(queryClient, {
        error,
        input: { bookId, change: "updatedInBook" },
      });
    },
    onSuccess: (_character, { bookId }) => {
      void characterChangeEffects.charactersChanged(queryClient, {
        bookId,
        change: "updatedInBook",
      });
    },
  });
}
