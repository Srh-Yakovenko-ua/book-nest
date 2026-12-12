"use client";

import type { CharacterRevealFieldKey, Nullable } from "@app/shared";

import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { characterDetailsQueryOptions, useCharacterDetails } from "../api/use-character-details";
import {
  addRevealKey,
  type CharacterRevealControl,
  findRevealFocusTarget,
  isFieldHidden,
} from "../model/character-spoiler";

type RevealState = {
  confirmed: CharacterRevealFieldKey[];
  pending: Nullable<CharacterRevealFieldKey>;
};

type UseRevealedCharacterDetailsArgs = {
  characterId: string;
  contextBookId?: string;
  focusContainer: Nullable<HTMLElement>;
};

export function useRevealedCharacterDetails({
  characterId,
  contextBookId,
  focusContainer,
}: UseRevealedCharacterDetailsArgs) {
  const tToast = useTranslations("characters.toast");
  const queryClient = useQueryClient();
  const focusRequest = useRef<Nullable<CharacterRevealFieldKey>>(null);
  const [revealState, setRevealState] = useState<RevealState>({ confirmed: [], pending: null });

  const requestedKeys =
    revealState.pending === null
      ? revealState.confirmed
      : addRevealKey(revealState.confirmed, revealState.pending);
  const details = useCharacterDetails({
    characterId,
    contextBookId,
    keepsPreviousData: true,
    revealFieldIds: revealState.confirmed,
  });
  useCharacterDetails({
    characterId,
    contextBookId,
    enabled: revealState.pending !== null,
    revealFieldIds: requestedKeys,
  });

  useEffect(() => {
    const requested = focusRequest.current;
    if (requested === null || revealState.pending !== null || details.data === undefined) return;
    focusRequest.current = null;
    if (isFieldHidden(details.data.hiddenFields, requested) || focusContainer === null) return;
    findRevealFocusTarget(focusContainer, requested)?.focus();
  }, [details.data, focusContainer, revealState.pending]);

  async function revealField(field: CharacterRevealFieldKey): Promise<boolean> {
    if (revealState.pending !== null || revealState.confirmed.includes(field)) return false;
    const target = addRevealKey(revealState.confirmed, field);
    focusRequest.current = field;
    setRevealState({ confirmed: revealState.confirmed, pending: field });
    try {
      await queryClient.fetchQuery(
        characterDetailsQueryOptions({ characterId, contextBookId, revealFieldIds: target }),
      );
      setRevealState({ confirmed: target, pending: null });
      return true;
    } catch {
      toast.error(tToast("revealError"));
      setRevealState((current) => ({ ...current, pending: null }));
      return false;
    }
  }

  function concealField(field: CharacterRevealFieldKey) {
    setRevealState((current) => ({
      ...current,
      confirmed: current.confirmed.filter((key) => key !== field),
    }));
  }

  const reveal: CharacterRevealControl = {
    conceal: concealField,
    isRevealed: (field) => revealState.confirmed.includes(field),
    onReveal: revealField,
    pending: revealState.pending,
  };

  return { details, reveal };
}
