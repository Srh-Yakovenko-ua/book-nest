"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";

import type { ShowHiddenCharacterNotes } from "../hooks/use-character-note-created-feedback";
import type { NoteCharacterContext } from "../model/note-characters";

import { useCharacterNoteCreatedFeedback } from "../hooks/use-character-note-created-feedback";
import { noteCharacterContextForBook } from "../model/note-characters";
import { characterNoteCreateTarget } from "./character-notes-tab";
import { NoteFormDialog } from "./note-form-dialog";

type CharacterNoteAddButtonProps = {
  bookId?: string;
  context: NoteCharacterContext;
  fallbackFocusRef?: RefObject<Nullable<HTMLElement>>;
  onShowHiddenNotes: ShowHiddenCharacterNotes;
};

export function CharacterNoteAddButton({
  bookId,
  context,
  fallbackFocusRef,
  onShowHiddenNotes,
}: CharacterNoteAddButtonProps) {
  const t = useTranslations("notes.archive");
  const [isOpen, setOpen] = useState(false);
  const buttonRef = useRef<Nullable<HTMLButtonElement>>(null);
  const announceCreated = useCharacterNoteCreatedFeedback({
    characterId: context.character.id,
    onShowHidden: onShowHiddenNotes,
  });

  return (
    <>
      <Button onClick={() => setOpen(true)} ref={buttonRef} size="sm" variant="secondary">
        <UiIcon name="plus" size={14} />
        {t("addNote")}
      </Button>
      <NoteFormDialog
        fallbackFocusRef={fallbackFocusRef}
        onCreated={announceCreated}
        onOpenChange={setOpen}
        open={isOpen}
        returnFocusRef={buttonRef}
        target={characterNoteCreateTarget(
          noteCharacterContextForBook({ bookId: bookId ?? null, context }),
        )}
      />
    </>
  );
}
