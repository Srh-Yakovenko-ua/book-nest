import type { CharacterDetailsView, Nullable } from "@app/shared";

import { CharacterDetailsViewSchema } from "@app/shared";

import {
  charactersControllerGetById,
  charactersControllerGetForEdit,
} from "@/shared/api/generated/endpoints/characters/characters";

import { ALL_REVEAL_FIELD_KEYS } from "../model/character-spoiler";

export async function readFreshCharacter({
  bookId,
  characterId,
}: {
  bookId: Nullable<string>;
  characterId: string;
}): Promise<CharacterDetailsView> {
  return CharacterDetailsViewSchema.parse(
    bookId === null
      ? await charactersControllerGetForEdit(characterId)
      : await charactersControllerGetById(characterId, {
          contextBookId: bookId,
          revealFieldIds: ALL_REVEAL_FIELD_KEYS,
        }),
  );
}
