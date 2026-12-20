"use client";

import type { CharacterDeletionResult } from "@app/shared";

import { TRASH_RESTORE_ERROR_CODES } from "@app/shared";
import { useTranslations } from "next-intl";

import type { FeedbackMessage } from "@/lib/recovery-feedback";

import { classifyMutationError } from "@/lib/api-errors";
import { showRecoveryToast } from "@/lib/recovery-feedback";

import type { SoftDeleteCharacterInput } from "../api/use-soft-delete-character";

import { useRestoreCharacter } from "../api/use-restore-character";
import { useSoftDeleteCharacter } from "../api/use-soft-delete-character";

type DeleteWithUndoRequest = SoftDeleteCharacterInput & {
  name: string;
  onDeleted: () => void;
};

export function useDeleteCharacterWithUndo() {
  const t = useTranslations("characters.delete.feedback");
  const tToast = useTranslations("characters.toast");
  const tCommon = useTranslations("common");
  const softDelete = useSoftDeleteCharacter();
  const restore = useRestoreCharacter();

  function restoreFailure(error: unknown): FeedbackMessage {
    const failure = classifyMutationError(error);
    if (failure.kind === "unknown") {
      return {
        description: tCommon("outcome.unknownDescription"),
        title: tCommon("outcome.unknownTitle"),
        tone: "warning",
      };
    }
    switch (failure.error.code) {
      case TRASH_RESTORE_ERROR_CODES.alreadyActive:
        return { title: t("alreadyRestored"), tone: "info" };
      case TRASH_RESTORE_ERROR_CODES.stale:
        return { description: t("checkTrash"), title: t("stale"), tone: "info" };
      default:
        return { description: t("checkTrash"), title: tToast("restoreError"), tone: "error" };
    }
  }

  async function restoreDeleted(receipt: CharacterDeletionResult): Promise<FeedbackMessage> {
    try {
      await restore.mutateAsync({
        characterId: receipt.characterId,
        expectedDeletedAt: receipt.deletedAt,
      });
      return { title: tToast("restored"), tone: "success" };
    } catch (error) {
      return restoreFailure(error);
    }
  }

  function announceDeleted({ name, receipt }: { name: string; receipt: CharacterDeletionResult }) {
    const message: FeedbackMessage = { title: tToast("deleted"), tone: "success" };
    showRecoveryToast({
      action: {
        accessibleLabel: t("restoreCharacter", { name }),
        label: t("restore"),
        pendingTitle: tCommon("pending.restoring"),
        run: () => restoreDeleted(receipt),
      },
      durability: {
        entityType: "character",
        fallback: { ...message, description: t("inTrash") },
        kind: "trash",
      },
      message,
      targetKey: `character:${receipt.characterId}`,
    });
  }

  async function deleteWithUndo({
    characterId,
    expectedImpact,
    name,
    onDeleted,
  }: DeleteWithUndoRequest): Promise<void> {
    const receipt = await softDelete.mutateAsync({ characterId, expectedImpact });
    onDeleted();
    announceDeleted({ name, receipt });
  }

  return { deleteWithUndo, isPending: softDelete.isPending };
}
