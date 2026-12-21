"use client";

import type {
  BookCharacterView,
  CharacterAttitude,
  CharacterDetailsView,
  Nullable,
} from "@app/shared";

import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { captureSession, isCurrentSession } from "@/lib/auth-bridge";

import { useUpdateBookCharacter } from "../api/use-update-book-character";
import { useLatestAttitudeSave } from "./use-latest-attitude-save";

export function useBookAttitudeChoice({
  appearance,
  character,
}: {
  appearance: BookCharacterView;
  character: CharacterDetailsView;
}) {
  const tToast = useTranslations("characters.toast");
  const updateBookCharacter = useUpdateBookCharacter();
  const savedAppearance = updateBookCharacter.data?.appearances.find(
    (entry) => entry.bookId === appearance.bookId,
  );
  const savedBookAttitude =
    savedAppearance === undefined ? appearance.attitude : savedAppearance.attitude;

  async function saveBookAttitude(attitude: Nullable<CharacterAttitude>) {
    const scope = captureSession();
    try {
      await updateBookCharacter.mutateAsync({
        bookId: appearance.bookId,
        characterId: character.id,
        input: { attitude },
      });
    } catch {
      if (isCurrentSession(scope)) toast.error(tToast("updateError"));
    }
  }

  const bookChoice = useLatestAttitudeSave({ save: saveBookAttitude, saved: savedBookAttitude });

  return { ...bookChoice, locked: updateBookCharacter.isPending };
}
