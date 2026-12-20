"use client";

import type { NoteDeletionResult, NoteView } from "@app/shared";

import { TRASH_RESTORE_ERROR_CODES } from "@app/shared";
import { useTranslations } from "next-intl";

import type { FeedbackMessage, FeedbackSession } from "@/lib/recovery-feedback";

import { classifyMutationError } from "@/lib/api-errors";
import { showRecoveryToast } from "@/lib/recovery-feedback";

import { useRestoreNote } from "../api/use-restore-note";

export function useNoteDeletionFeedback() {
  const t = useTranslations("notes.deleteFeedback");
  const tToast = useTranslations("notes.toast");
  const tCommon = useTranslations("common");
  const restoreNote = useRestoreNote();

  function restoreFailure(error: unknown): FeedbackMessage {
    const classified = classifyMutationError(error);
    if (classified.kind === "unknown") {
      return {
        description: tCommon("outcome.unknownDescription"),
        title: tCommon("outcome.unknownTitle"),
        tone: "warning",
      };
    }
    switch (classified.error.code) {
      case TRASH_RESTORE_ERROR_CODES.alreadyActive:
        return { title: t("alreadyRestored"), tone: "info" };
      case TRASH_RESTORE_ERROR_CODES.parentInactive:
        return { description: t("parentInactive"), title: t("restoreFailed"), tone: "error" };
      case TRASH_RESTORE_ERROR_CODES.stale:
        return { description: t("checkTrash"), title: t("stale"), tone: "info" };
      default:
        return { description: t("checkTrash"), title: t("restoreFailed"), tone: "error" };
    }
  }

  async function restore({
    note,
    receipt,
  }: {
    note: NoteView;
    receipt: NoteDeletionResult;
  }): Promise<FeedbackMessage> {
    try {
      await restoreNote.mutateAsync({ note, receipt });
      return { title: t("restored"), tone: "success" };
    } catch (error) {
      return restoreFailure(error);
    }
  }

  function announceNoteDeleted({
    note,
    receipt,
    session,
  }: {
    note: NoteView;
    receipt: NoteDeletionResult;
    session: FeedbackSession;
  }) {
    const message: FeedbackMessage = { title: tToast("deleted"), tone: "success" };
    showRecoveryToast({
      action: {
        accessibleLabel: t("restoreNote"),
        label: t("restore"),
        pendingTitle: tCommon("pending.restoring"),
        run: () => restore({ note, receipt }),
      },
      durability: {
        entityType: "note",
        fallback: { ...message, description: t("inTrash") },
        kind: "trash",
      },
      message,
      session,
      targetKey: `note:${receipt.noteId}`,
    });
  }

  return { announceNoteDeleted };
}
