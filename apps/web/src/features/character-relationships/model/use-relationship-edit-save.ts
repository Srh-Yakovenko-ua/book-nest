"use client";

import type { CharacterRelationshipDetailsView, Nullable } from "@app/shared";

import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import type { useSubmissionOutcome } from "@/hooks/use-submission-outcome";

import { assertCurrentSession, captureSession, isCurrentSession } from "@/lib/auth-bridge";

import type { RelationshipEditRoles } from "./relationship-form-input";
import type { RelationshipFormValues } from "./relationship-form-schema";

import {
  refreshRelationships,
  refreshRelationshipsAndDictionaries,
} from "../api/relationship-mutation-effects";
import { readEditableRelationship } from "../api/use-relationship-editable";
import { useUpdateRelationship } from "../api/use-update-relationship";
import { useUpsertRelationshipBookState } from "../api/use-upsert-relationship-book-state";
import {
  toRelationshipBookStateChange,
  toUpdateRelationshipInput,
} from "./relationship-form-input";
import { toRelationshipSaveError } from "./relationship-save-error";

type RelationshipEditSaveOptions = {
  onEdgeSaved: () => void;
  onLaterInput: (confirmed: Nullable<CharacterRelationshipDetailsView>) => void;
  onSaved: () => void;
  outcome: ReturnType<typeof useSubmissionOutcome>;
  readValues: () => unknown;
  relationship: CharacterRelationshipDetailsView;
  reportSaveError: (error: unknown) => void;
  sourceCharacterId: string;
};

type SaveOptions = {
  confirmWarnings: boolean;
  roles: RelationshipEditRoles;
};

export function useRelationshipEditSave({
  onEdgeSaved,
  onLaterInput,
  onSaved,
  outcome,
  readValues,
  relationship,
  reportSaveError,
  sourceCharacterId,
}: RelationshipEditSaveOptions) {
  const tPartialSave = useTranslations("relationships.editor.partialSave");
  const tToast = useTranslations("relationships.toast");
  const queryClient = useQueryClient();
  const updateRelationship = useUpdateRelationship();
  const upsertBookState = useUpsertRelationshipBookState();
  const [savedEdge, setSavedEdge] = useState<Nullable<CharacterRelationshipDetailsView>>(null);
  const latestSourceRef = useRef(sourceCharacterId);

  useEffect(() => {
    latestSourceRef.current = sourceCharacterId;
  }, [sourceCharacterId]);

  async function save(values: RelationshipFormValues, { confirmWarnings, roles }: SaveOptions) {
    let edge = savedEdge;
    let confirmed: Nullable<CharacterRelationshipDetailsView> = null;
    let isBookStateUnsent = false;
    let isEdgeAnswerMissing = false;

    async function saveEdge() {
      const input = toUpdateRelationshipInput({
        confirmWarnings,
        relationship: edge ?? relationship,
        roles,
        values,
      });
      if (input === null) return;
      const scope = captureSession();
      isEdgeAnswerMissing = true;
      edge = await updateRelationship.mutateAsync({ input, relationshipId: relationship.id });
      isEdgeAnswerMissing = false;
      assertCurrentSession(scope);
      onEdgeSaved();
    }

    async function saveBookState() {
      const change = toRelationshipBookStateChange({ relationship, values });
      if (change === null) return;
      const scope = captureSession();
      try {
        await upsertBookState.mutateAsync({ ...change, relationshipId: relationship.id });
      } catch (error) {
        if (isCurrentSession(scope)) setSavedEdge(edge);
        throw error;
      }
    }

    async function isSaved() {
      const stored = await readEditableRelationship({ relationshipId: relationship.id });
      confirmed = stored;
      const isEdgeStored =
        toUpdateRelationshipInput({ confirmWarnings, relationship: stored, roles, values }) ===
        null;
      const isBookStateStored =
        toRelationshipBookStateChange({ relationship: stored, values }) === null;
      if (!isEdgeAnswerMissing) return isEdgeStored && isBookStateStored;
      isBookStateUnsent =
        !isBookStateStored && toRelationshipBookStateChange({ relationship, values }) !== null;
      return isEdgeStored;
    }

    await outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (!isMounted) {
          toast.error(tToast("updateError"));
          return;
        }
        const isExplainedByPartialSave =
          edge !== null && toRelationshipSaveError(error).kind === "unknown";
        if (!isExplainedByPartialSave) reportSaveError(error);
      },
      onSaved: ({ hasLaterInput, isMounted }) => {
        if (isBookStateUnsent) {
          if (!isMounted) {
            toast.warning(tPartialSave("title"));
            return;
          }
          onEdgeSaved();
          setSavedEdge(confirmed);
          return;
        }
        toast.success(tToast("updated"));
        if (!isMounted) return;
        if (!hasLaterInput) {
          onSaved();
          return;
        }
        setSavedEdge(null);
        onLaterInput(confirmed);
      },
      readInput: () => [readValues(), latestSourceRef.current],
      refreshVerified: () =>
        isEdgeAnswerMissing
          ? refreshRelationshipsAndDictionaries(queryClient)
          : refreshRelationships(queryClient),
      verify: isSaved,
      write: async () => {
        await saveEdge();
        await saveBookState();
      },
    });
  }

  return {
    isPartiallySaved: savedEdge !== null,
    save,
    storedRelationship: savedEdge ?? relationship,
  };
}
