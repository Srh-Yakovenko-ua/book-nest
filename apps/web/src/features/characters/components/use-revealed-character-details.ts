"use client";

import type { CharacterDetailsView, CharacterRevealFieldKey, Nullable } from "@app/shared";

import { hashKey, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { captureSession, isCurrentSession } from "@/lib/auth-bridge";

import { characterDetailsQueryOptions, useCharacterDetails } from "../api/use-character-details";
import {
  addRevealKey,
  characterContentStamp,
  characterProtectionSignature,
  type CharacterRevealControl,
  findRevealFocusTarget,
} from "../model/character-spoiler";

type PendingReveal = {
  field: CharacterRevealFieldKey;
  token: number;
};

type RevealAnnouncement = "concealed" | "revealed";

type RevealFocusRequest = {
  field: CharacterRevealFieldKey;
  scope: string;
};

type RevealState = {
  announcement: Nullable<RevealAnnouncement>;
  confirmed: CharacterRevealFieldKey[];
  pending: Nullable<PendingReveal>;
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
  const focusRequest = useRef<Nullable<RevealFocusRequest>>(null);
  const revealRequestCount = useRef(0);

  const maskedDetails = useCharacterDetails({ characterId, contextBookId });
  const scope = JSON.stringify([
    characterId,
    contextBookId ?? null,
    protectionSignatureOf(maskedDetails.data),
  ]);
  const [storedState, setRevealState] = useState<RevealState>(() => emptyRevealState(scope));
  if (storedState.scope !== scope) setRevealState(emptyRevealState(scope));
  const revealState = storedState.scope === scope ? storedState : emptyRevealState(scope);

  const details = useCharacterDetails({
    characterId,
    contextBookId,
    keepsPreviousData: true,
    maskedFallback: maskedDetails.data,
    revealFieldIds: revealState.confirmed,
  });

  if (
    revealState.confirmed.length > 0 &&
    !isRevealedDataCurrent({ masked: maskedDetails.data, revealed: details })
  ) {
    setRevealState(emptyRevealState(scope));
  }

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
    revealRequestCount.current += 1;
    const token = revealRequestCount.current;
    const expectedStamp =
      maskedDetails.data === undefined ? null : characterContentStamp(maskedDetails.data);
    const maskedOptions = characterDetailsQueryOptions({ characterId, contextBookId });
    const maskedQueryHash = hashKey(maskedOptions.queryKey);
    const requestedSignature = protectionSignatureOf(maskedDetails.data);
    let hasMaskedChanged = false;
    focusRequest.current = { field, scope };
    setRevealState({ ...revealState, pending: { field, token } });

    const stopWatchingMasked = queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== "updated" || event.query.queryHash !== maskedQueryHash) return;
      const maskedSignature = protectionSignatureOf(
        queryClient.getQueryData(maskedOptions.queryKey),
      );
      if (maskedSignature !== requestedSignature) hasMaskedChanged = true;
    });

    const session = captureSession();
    const revealed = await queryClient
      .fetchQuery({
        ...characterDetailsQueryOptions({
          characterId,
          contextBookId,
          revealFieldIds: addRevealKey(revealState.confirmed, field),
        }),
        staleTime: 0,
      })
      .catch(() => null)
      .finally(stopWatchingMasked);

    if (!isCurrentSession(session)) return false;

    if (revealed === null) {
      toast.error(tToast("revealError"));
      setRevealState((current) => withoutPending({ current, token }));
      return false;
    }

    if (hasMaskedChanged) {
      setRevealState((current) => withoutPending({ current, token }));
      return false;
    }

    if (characterContentStamp(revealed) !== expectedStamp) {
      setRevealState((current) => withoutPending({ current, token }));
      void queryClient.invalidateQueries({ exact: true, queryKey: maskedOptions.queryKey });
      return false;
    }

    setRevealState((current) =>
      current.pending?.token === token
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
    pending: revealState.pending?.field ?? null,
  };

  const announcement = revealState.announcement === null ? "" : tSpoiler(revealState.announcement);

  return { announcement, details, reveal };
}

function emptyRevealState(scope: string): RevealState {
  return { announcement: null, confirmed: [], pending: null, scope };
}

function isRevealedDataCurrent({
  masked,
  revealed,
}: {
  masked: CharacterDetailsView | undefined;
  revealed: { data: CharacterDetailsView | undefined; isPlaceholderData: boolean };
}): boolean {
  if (masked === undefined || revealed.data === undefined || revealed.isPlaceholderData)
    return true;
  return characterContentStamp(revealed.data) === characterContentStamp(masked);
}

function protectionSignatureOf(details: CharacterDetailsView | undefined): Nullable<string> {
  return details === undefined ? null : characterProtectionSignature(details);
}

function withoutPending({ current, token }: { current: RevealState; token: number }): RevealState {
  return current.pending?.token === token ? { ...current, pending: null } : current;
}
