"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode, RefObject } from "react";

import { useRef, useState } from "react";

import type { CharacterFactBookChoice } from "../model/character-fact-books";

import { CharacterFactFormDialog } from "./character-fact-form-dialog";

export type CharacterFactCreateDialogOptions = {
  books: CharacterFactBookChoice;
  characterId: string;
  fallbackFocusRef?: RefObject<Nullable<HTMLElement>>;
};

type CreateDialogState = {
  open: boolean;
  session: number;
};

export function useCharacterFactCreateDialog({
  books,
  characterId,
  fallbackFocusRef,
}: CharacterFactCreateDialogOptions): {
  dialog: ReactNode;
  open: (trigger: Nullable<HTMLElement>) => void;
} {
  const [state, setState] = useState<Nullable<CreateDialogState>>(null);
  const returnFocusRef = useRef<Nullable<HTMLElement>>(null);

  function open(trigger: Nullable<HTMLElement>) {
    returnFocusRef.current = trigger;
    setState((current) => ({ open: true, session: (current?.session ?? 0) + 1 }));
  }

  function close() {
    setState((current) => (current === null ? null : { ...current, open: false }));
  }

  return {
    dialog:
      state === null ? null : (
        <CharacterFactFormDialog
          characterId={characterId}
          fallbackFocusRef={fallbackFocusRef ?? returnFocusRef}
          key={state.session}
          onClose={close}
          open={state.open}
          returnFocusRef={returnFocusRef}
          target={{ books, mode: "create" }}
        />
      ),
    open,
  };
}
