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
} from "../model/character-spoiler";

type RevealAnnouncement = "concealed" | "revealed";

type RevealFocusRequest = {
  field: CharacterRevealFieldKey;
  scope: string;
};

type RevealState = {
  announcement: Nullable<RevealAnnouncement>;
  confirmed: CharacterRevealFieldKey[];
  pending: Nullable<CharacterRevealFieldKey>;
  scope: string;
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
  const tSpoiler = useTranslations("common.spoiler");
  const queryClient = useQueryClient();
  const scope = `${characterId}:${contextBookId ?? ""}`;
  const focusRequest = useRef<Nullable<RevealFocusRequest>>(null);
  const [storedState, setRevealState] = useState<RevealState>(() => emptyRevealState(scope));
  if (storedState.scope !== scope) setRevealState(emptyRevealState(scope));
  const revealState = storedState.scope === scope ? storedState : emptyRevealState(scope);

  const maskedDetails = useCharacterDetails({ characterId, contextBookId, enabled: false });
  const details = useCharacterDetails({
    characterId,
    contextBookId,
    keepsPreviousData: true,
    maskedFallback: maskedDetails.data,
    revealFieldIds: revealState.confirmed,
  });

  useEffect(() => {
    const request = focusRequest.current;
    if (request === null || request.scope !== scope) return;
    if (revealState.pending !== null || details.data === undefined || details.isPlaceholderData) {
      return;
    }
    focusRequest.current = null;
    if (focusContainer === null) return;
    findRevealFocusTarget(focusContainer, request.field)?.focus();
  }, [details.data, details.isPlaceholderData, focusContainer, revealState.pending, scope]);

  async function revealField(field: CharacterRevealFieldKey): Promise<boolean> {
    if (revealState.pending !== null || revealState.confirmed.includes(field)) return false;
    const requestScope = scope;
    focusRequest.current = { field, scope: requestScope };
    setRevealState({ ...revealState, pending: field });
    try {
      await queryClient.fetchQuery(
        characterDetailsQueryOptions({
          characterId,
          contextBookId,
          revealFieldIds: addRevealKey(revealState.confirmed, field),
        }),
      );
    } catch {
      toast.error(tToast("revealError"));
      setRevealState((current) =>
        isPendingReveal({ current, field, scope: requestScope })
          ? { ...current, pending: null }
          : current,
      );
      return false;
    }
    setRevealState((current) =>
      isPendingReveal({ current, field, scope: requestScope })
        ? {
            ...current,
            announcement: "revealed",
            confirmed: addRevealKey(current.confirmed, field),
            pending: null,
          }
        : current,
    );
    return true;
  }

  function removeRevealKey(field: CharacterRevealFieldKey, announcement: RevealAnnouncement) {
    setRevealState((current) =>
      current.scope !== scope || !current.confirmed.includes(field)
        ? current
        : {
            ...current,
            announcement,
            confirmed: current.confirmed.filter((key) => key !== field),
          },
    );
  }

  function hideField(field: CharacterRevealFieldKey) {
    if (!revealState.confirmed.includes(field)) return;
    focusRequest.current = { field, scope };
    removeRevealKey(field, "concealed");
  }

  const reveal: CharacterRevealControl = {
    conceal: (field) => removeRevealKey(field, "concealed"),
    hide: hideField,
    isRevealed: (field) => revealState.confirmed.includes(field),
    onReveal: revealField,
    pending: revealState.pending,
  };

  const announcement = revealState.announcement === null ? "" : tSpoiler(revealState.announcement);

  return { announcement, details, reveal };
}

function emptyRevealState(scope: string): RevealState {
  return { announcement: null, confirmed: [], pending: null, scope };
}

function isPendingReveal({
  current,
  field,
  scope,
}: {
  current: RevealState;
  field: CharacterRevealFieldKey;
  scope: string;
}): boolean {
  return current.scope === scope && current.pending === field;
}
