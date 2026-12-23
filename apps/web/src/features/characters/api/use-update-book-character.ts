import type { CharacterDetailsView, UpdateBookCharacter } from "@app/shared";

import { CharacterDetailsViewSchema } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { bookCharactersControllerUpdateInBook } from "@/shared/api/generated/endpoints/characters/characters";

import { characterChangeEffects } from "./character-change-effects";

const NOTE_VISIBLE_BOOK_CHARACTER_FIELDS = [
  "displayName",
  "displayNameIsSpoiler",
  "portraitIsSpoiler",
  "portraitMediaId",
] as const satisfies readonly (keyof UpdateBookCharacter)[];

type UpdateBookCharacterVariables = {
  bookId: string;
  characterId: string;
  input: UpdateBookCharacter;
};

export function bookCharacterChangeOf(
  input: UpdateBookCharacter,
): "renamedInBook" | "updatedInBook" {
  return NOTE_VISIBLE_BOOK_CHARACTER_FIELDS.some((field) => input[field] !== undefined)
    ? "renamedInBook"
    : "updatedInBook";
}

export function useRefreshUpdatedBookCharacter() {
  const queryClient = useQueryClient();

  return ({ bookId, input }: Pick<UpdateBookCharacterVariables, "bookId" | "input">) => {
    void characterChangeEffects.charactersChanged(queryClient, {
      bookId,
      change: bookCharacterChangeOf(input),
    });
  };
}

export function useUpdateBookCharacter() {
  const refreshUpdatedBookCharacter = useRefreshUpdatedBookCharacter();

  return useMutation({
    mutationFn: async ({
      bookId,
      characterId,
      input,
    }: UpdateBookCharacterVariables): Promise<CharacterDetailsView> =>
      CharacterDetailsViewSchema.parse(
        await bookCharactersControllerUpdateInBook(bookId, characterId, input),
      ),
    onSuccess: (_character, variables) => refreshUpdatedBookCharacter(variables),
  });
}
