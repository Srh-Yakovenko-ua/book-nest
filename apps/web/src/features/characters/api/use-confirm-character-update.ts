import type { CharacterDetailsView, UpdateBookCharacter, UpdateCharacter } from "@app/shared";

import { CharacterDetailsViewSchema } from "@app/shared";
import { useQueryClient } from "@tanstack/react-query";

import {
  charactersControllerGetById,
  charactersControllerGetForEdit,
} from "@/shared/api/generated/endpoints/characters/characters";

import { ALL_REVEAL_FIELD_KEYS } from "../model/character-spoiler";
import { characterChangeEffects } from "./character-change-effects";
import { bookCharacterChangeOf } from "./use-update-book-character";
import { characterChangeOf } from "./use-update-character";

type SavedCheck = {
  characterId: string;
  isSaved: (character: CharacterDetailsView) => boolean;
};

export function useConfirmCharacterUpdate() {
  const queryClient = useQueryClient();

  async function confirmBookUpdate({
    bookId,
    characterId,
    input,
    isSaved,
  }: SavedCheck & { bookId: string; input: UpdateBookCharacter }): Promise<boolean> {
    const character = CharacterDetailsViewSchema.parse(
      await charactersControllerGetById(characterId, {
        contextBookId: bookId,
        revealFieldIds: ALL_REVEAL_FIELD_KEYS,
      }),
    );
    if (!isSaved(character)) return false;
    void characterChangeEffects.charactersChanged(queryClient, {
      bookId,
      change: bookCharacterChangeOf(input),
    });
    return true;
  }

  async function confirmGlobalUpdate({
    characterId,
    input,
    isSaved,
  }: SavedCheck & { input: UpdateCharacter }): Promise<boolean> {
    const character = CharacterDetailsViewSchema.parse(
      await charactersControllerGetForEdit(characterId),
    );
    if (!isSaved(character)) return false;
    void characterChangeEffects.charactersChanged(queryClient, {
      change: characterChangeOf(input),
    });
    return true;
  }

  return { confirmBookUpdate, confirmGlobalUpdate };
}
