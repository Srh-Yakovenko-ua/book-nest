import type { BookCharacterView, Nullable } from "@app/shared";

import { CharacterDetailsViewSchema } from "@app/shared";

import { charactersControllerGetById } from "@/shared/api/generated/endpoints/characters/characters";

export async function readSavedImpression({
  bookId,
  characterId,
}: {
  bookId: string;
  characterId: string;
}): Promise<Nullable<BookCharacterView>> {
  const { appearances } = CharacterDetailsViewSchema.parse(
    await charactersControllerGetById(characterId, {
      contextBookId: bookId,
      revealFieldIds: ["personalImpression"],
    }),
  );
  return appearances.find((appearance) => appearance.bookId === bookId) ?? null;
}
