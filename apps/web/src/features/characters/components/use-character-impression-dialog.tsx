"use client";

import type { BookCharacterView, CharacterDetailsView, Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { SpoilerEditBoundaryDialog } from "@/components/spoiler-edit-boundary-dialog";
import { captureSession, isCurrentSession } from "@/lib/auth-bridge";

import type { CharacterImpressionFormTarget } from "../model/character-impression-form";

import { characterDetailsQueryOptions } from "../api/use-character-details";
import { characterImpressionFormTargetOf } from "../model/character-impression-form";
import { type CharacterRevealControl, isFieldHidden } from "../model/character-spoiler";
import { CharacterImpressionFormDialog } from "./character-impression-form-dialog";

type EditBoundary = "closed" | "confirmed" | "open";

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
  const tToast = useTranslations("characters.toast");
  const queryClient = useQueryClient();
  const [state, setState] = useState<Nullable<ImpressionDialogState>>(null);
  const [boundary, setBoundary] = useState<EditBoundary>("closed");
  const returnFocusRef = useRef<Nullable<HTMLElement>>(null);

  function openForm(target: CharacterImpressionFormTarget) {
    setState((current) => ({ open: true, session: (current?.session ?? 0) + 1, target }));
  }

  function open(trigger: Nullable<HTMLElement>) {
    returnFocusRef.current = trigger;
    if (isFieldHidden(appearance.hiddenFields, "personalImpression")) {
      setBoundary("open");
      return;
    }
    const target = characterImpressionFormTargetOf(appearance);
    if (target !== null) openForm(target);
  }

  async function loadHiddenImpressionTarget(): Promise<Nullable<CharacterImpressionFormTarget>> {
    const owned = await queryClient.fetchQuery(
      characterDetailsQueryOptions({
        characterId: character.id,
        contextBookId: appearance.bookId,
        revealFieldIds: ["personalImpression"],
      }),
    );
    const ownedAppearance = owned.appearances.find((entry) => entry.bookId === appearance.bookId);
    return ownedAppearance === undefined ? null : characterImpressionFormTargetOf(ownedAppearance);
  }

  async function confirmBoundary() {
    setBoundary("confirmed");
    const scope = captureSession();
    const target = await loadHiddenImpressionTarget().catch(() => null);
    setBoundary("closed");
    if (!isCurrentSession(scope)) return;
    if (target === null) {
      toast.error(tToast("revealError"));
      returnFocusRef.current?.focus();
      return;
    }
    openForm(target);
  }

  function close() {
    setState((current) => (current === null ? null : { ...current, open: false }));
  }

  return {
    dialog: (
      <>
        <SpoilerEditBoundaryDialog
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (boundary !== "confirmed") returnFocusRef.current?.focus();
          }}
          onConfirm={() => void confirmBoundary()}
          onOpenChange={(next) => {
            if (!next) setBoundary((current) => (current === "open" ? "closed" : current));
          }}
          open={boundary === "open"}
        />
        {state === null ? null : (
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
        )}
      </>
    ),
    open,
  };
}
