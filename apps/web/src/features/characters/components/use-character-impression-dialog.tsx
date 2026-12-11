"use client";

import type { BookCharacterView, CharacterDetailsView, Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useRef, useState } from "react";

import type { CharacterImpressionFormTarget } from "../model/character-impression-form";
import type { CharacterRevealControl } from "../model/character-spoiler";

import { characterImpressionFormTargetOf } from "../model/character-impression-form";
import { CharacterImpressionFormDialog } from "./character-impression-form-dialog";

type ImpressionDialogState = {
  open: boolean;
  session: number;
  target: CharacterImpressionFormTarget;
};

type UseCharacterImpressionDialogOptions = {
  appearance: BookCharacterView;
  character: CharacterDetailsView;
  focusFallback: () => void;
  reveal: CharacterRevealControl;
};

export function useCharacterImpressionDialog({
  appearance,
  character,
  focusFallback,
  reveal,
}: UseCharacterImpressionDialogOptions): {
  dialog: ReactNode;
  open: (trigger: Nullable<HTMLElement>) => void;
} {
  const [state, setState] = useState<Nullable<ImpressionDialogState>>(null);
  const returnFocusRef = useRef<Nullable<HTMLElement>>(null);

  function open(trigger: Nullable<HTMLElement>) {
    const target = characterImpressionFormTargetOf(appearance);
    if (target === null) return;
    returnFocusRef.current = trigger;
    setState((current) => ({ open: true, session: (current?.session ?? 0) + 1, target }));
  }

  function close() {
    setState((current) => (current === null ? null : { ...current, open: false }));
  }

  return {
    dialog:
      state === null ? null : (
        <CharacterImpressionFormDialog
          appearance={appearance}
          character={character}
          focusFallback={focusFallback}
          key={state.session}
          onClose={close}
          onSpoilerSaved={() => reveal.conceal("personalImpression")}
          open={state.open}
          returnFocusRef={returnFocusRef}
          target={state.target}
        />
      ),
    open,
  };
}
