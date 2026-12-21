"use client";

import type { CharacterAttitude, CharacterDetailsView, Nullable } from "@app/shared";

import { isBefore, parseISO } from "date-fns";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { captureSession, isCurrentSession } from "@/lib/auth-bridge";

import { useUpdateCharacter } from "../api/use-update-character";
import { useLatestAttitudeSave } from "./use-latest-attitude-save";

export function useGlobalAttitudeChoice(character: CharacterDetailsView) {
  const tToast = useTranslations("characters.toast");
  const updateCharacter = useUpdateCharacter();
  const savedCharacter =
    updateCharacter.data === undefined ||
    isBefore(parseISO(updateCharacter.data.updatedAt), parseISO(character.updatedAt))
      ? character
      : updateCharacter.data;
  const savedGlobalAttitude = savedCharacter.globalAttitude;

  async function saveGlobalAttitude(globalAttitude: Nullable<CharacterAttitude>) {
    const scope = captureSession();
    try {
      await updateCharacter.mutateAsync({ characterId: character.id, input: { globalAttitude } });
    } catch {
      if (isCurrentSession(scope)) toast.error(tToast("updateError"));
    }
  }

  const globalChoice = useLatestAttitudeSave({
    save: saveGlobalAttitude,
    saved: savedGlobalAttitude,
  });

  return { ...globalChoice, locked: updateCharacter.isPending };
}
