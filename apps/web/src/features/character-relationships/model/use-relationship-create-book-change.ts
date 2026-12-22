"use client";

import type { Nullable } from "@app/shared";
import type { UseFormReturn } from "react-hook-form";

import { useRef, useState } from "react";

import type { SelectionCheck } from "@/lib/selection-check";

import { useReadSelectedBookCharacters } from "@/features/characters/api/use-selected-book-characters";
import { captureSession, isCurrentSession } from "@/lib/auth-bridge";
import { settledSelection, UNCHANGED_SELECTION } from "@/lib/selection-check";

import type { RelationshipCounterpartIds } from "./relationship-create-step";
import type { RelationshipFormInput, RelationshipFormValues } from "./relationship-form-schema";

import { bookStateChangedFromDefaults } from "./relationship-book-state-changes";
import {
  heldCounterparts,
  keepFocusParticipant,
  NO_COUNTERPARTS,
  restoreCounterparts,
} from "./relationship-create-step";
import { relationshipBookStateDefaults } from "./relationship-form-input";
import { toRelationshipParticipant } from "./relationship-participant";

type UseRelationshipCreateBookChangeArgs = {
  focusCharacterId: Nullable<string>;
  form: UseFormReturn<RelationshipFormInput, unknown, RelationshipFormValues>;
  onBookChanged: () => void;
  onPairBroken: () => void;
};

export function useRelationshipCreateBookChange({
  focusCharacterId,
  form,
  onBookChanged,
  onPairBroken,
}: UseRelationshipCreateBookChangeArgs) {
  const [pendingBookId, setPendingBookId] = useState<Nullable<string>>(null);
  const [counterpartCheck, setCounterpartCheck] = useState<SelectionCheck>(UNCHANGED_SELECTION);
  const heldRef = useRef<RelationshipCounterpartIds>(NO_COUNTERPARTS);
  const checkVersionRef = useRef(0);
  const readSelectedCharacters = useReadSelectedBookCharacters();
  const { clearErrors, getValues, setFocus, setValue } = form;

  function currentPair() {
    const [source, target] = getValues(["source", "target"]);
    return { source, target };
  }

  function applyBookChange(nextBookId: string) {
    const { source, target } = currentPair();
    heldRef.current = heldCounterparts({
      focusId: focusCharacterId,
      held: heldRef.current,
      pair: { source, target },
    });
    setValue("bookId", nextBookId, { shouldDirty: true });
    setValue("source", keepFocusParticipant({ focusId: focusCharacterId, participant: source }), {
      shouldDirty: true,
    });
    setValue("target", keepFocusParticipant({ focusId: focusCharacterId, participant: target }), {
      shouldDirty: true,
    });
    setValue("bookState", relationshipBookStateDefaults(null), { shouldDirty: true });
    clearErrors(["bookId", "source", "target", "bookState"]);
    clearErrors("root");
    onBookChanged();
    void checkCounterparts();
  }

  async function checkCounterparts() {
    const bookId = getValues("bookId");
    const characterIds = Object.values(heldRef.current).filter((id) => id !== null);
    checkVersionRef.current += 1;
    const version = checkVersionRef.current;
    if (bookId === null || characterIds.length === 0) {
      setCounterpartCheck(UNCHANGED_SELECTION);
      onPairBroken();
      return;
    }
    const session = captureSession();
    const isCurrent = () => version === checkVersionRef.current && isCurrentSession(session);
    setCounterpartCheck({ kind: "checking" });
    try {
      const roster = await readSelectedCharacters({ bookId, characterIds });
      if (!isCurrent()) return;
      const { droppedCount, keptCount, pair } = restoreCounterparts({
        held: heldRef.current,
        pair: currentPair(),
        roster: roster.map(toRelationshipParticipant),
      });
      heldRef.current = NO_COUNTERPARTS;
      setValue("source", pair.source, { shouldDirty: true });
      setValue("target", pair.target, { shouldDirty: true });
      clearErrors(["source", "target"]);
      setCounterpartCheck(settledSelection({ droppedCount, keptCount }));
      if (pair.source === null || pair.target === null) onPairBroken();
    } catch {
      if (isCurrent()) setCounterpartCheck({ kind: "failed" });
    }
  }

  function forgetReplacedCounterparts() {
    const { source, target } = currentPair();
    if (source === null || target === null) return;
    checkVersionRef.current += 1;
    heldRef.current = NO_COUNTERPARTS;
    setCounterpartCheck(UNCHANGED_SELECTION);
  }

  return {
    counterpartCheck,
    dialog: {
      onCancel: () => setPendingBookId(null),
      onCloseAutoFocus: (event: Event) => {
        event.preventDefault();
        setFocus("bookId");
      },
      onConfirm: () => {
        if (pendingBookId !== null) applyBookChange(pendingBookId);
        setPendingBookId(null);
      },
      open: pendingBookId !== null,
    },
    forgetReplacedCounterparts,
    requestBookChange: (nextBookId: Nullable<string>) => {
      if (nextBookId === null || nextBookId === getValues("bookId")) return;
      if (bookStateChangedFromDefaults(getValues("bookState"))) {
        setPendingBookId(nextBookId);
        return;
      }
      applyBookChange(nextBookId);
    },
    retryCounterpartCheck: () => void checkCounterparts(),
  };
}
