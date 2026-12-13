"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";

import type { NoteCharacterContext } from "../model/note-characters";

import { useCharacterNoteCreateDialog } from "./use-character-note-create-dialog";

type CharacterNoteAddButtonProps = {
  context: NoteCharacterContext;
  fallbackFocusRef?: RefObject<Nullable<HTMLElement>>;
};

export function CharacterNoteAddButton({ context, fallbackFocusRef }: CharacterNoteAddButtonProps) {
  const t = useTranslations("notes.archive");
  const createDialog = useCharacterNoteCreateDialog({ bookId: null, context, fallbackFocusRef });

  return (
    <>
      <Button
        onClick={(event) => createDialog.open(event.currentTarget)}
        size="sm"
        variant="secondary"
      >
        <UiIcon name="plus" size={14} />
        {t("addNote")}
      </Button>
      {createDialog.dialog}
    </>
  );
}
