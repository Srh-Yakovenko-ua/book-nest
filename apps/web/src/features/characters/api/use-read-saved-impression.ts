import type { BookCharacterView, Nullable } from "@app/shared";

import { CharacterDetailsViewSchema } from "@app/shared";
import { useQueryClient } from "@tanstack/react-query";

import { charactersControllerGetById } from "@/shared/api/generated/endpoints/characters/characters";

import { characterChangeEffects } from "./character-change-effects";

export function useReadSavedImpression() {
  const queryClient = useQueryClient();

  return async ({
    bookId,
    characterId,
  }: {
    bookId: string;
    characterId: string;
  }): Promise<Nullable<BookCharacterView>> => {
    void characterChangeEffects.charactersChanged(queryClient, {
      bookId,
      change: "updatedInBook",
    });
    const { appearances } = CharacterDetailsViewSchema.parse(
      await charactersControllerGetById(characterId, {
        contextBookId: bookId,
        revealFieldIds: ["personalImpression"],
      }),
    );
    return appearances.find((appearance) => appearance.bookId === bookId) ?? null;
  };
}
