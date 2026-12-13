"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode, RefObject } from "react";

import { useRef, useState } from "react";

import type { NoteCharacterContext } from "../model/note-characters";

import { noteCharacterContextForBook } from "../model/note-characters";
import { characterNoteCreateTarget } from "./character-notes-tab";
import { NoteFormDialog } from "./note-form-dialog";

export function useCharacterNoteCreateDialog({
  bookId,
  context,
  fallbackFocusRef,
}: {
  bookId: Nullable<string>;
  context: NoteCharacterContext;
  fallbackFocusRef?: RefObject<Nullable<HTMLElement>>;
}): {
  dialog: ReactNode;
  open: (trigger: Nullable<HTMLElement>) => void;
} {
  const [isOpen, setOpen] = useState(false);
  const returnFocusRef = useRef<Nullable<HTMLElement>>(null);

  function open(trigger: Nullable<HTMLElement>) {
    returnFocusRef.current = trigger;
    setOpen(true);
  }

  return {
    dialog: (
      <NoteFormDialog
        fallbackFocusRef={fallbackFocusRef}
        onOpenChange={setOpen}
        open={isOpen}
        returnFocusRef={returnFocusRef}
        target={characterNoteCreateTarget(noteCharacterContextForBook({ bookId, context }))}
      />
    ),
    open,
  };
}
