"use client";

import type { ListDeletionResult } from "@app/shared";

import { TRASH_RESTORE_ERROR_CODES } from "@app/shared";
import { useTranslations } from "next-intl";

import type { FeedbackMessage, FeedbackSession } from "@/lib/recovery-feedback";

import { classifyMutationError } from "@/lib/api-errors";
import { showRecoveryToast } from "@/lib/recovery-feedback";

import { useRestoreList } from "../api/use-restore-list";

export function useListDeletionFeedback() {
  const t = useTranslations("lists.manage.delete.feedback");
  const tToast = useTranslations("lists.manage.toast");
  const tCommon = useTranslations("common");
  const restoreList = useRestoreList();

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
      case TRASH_RESTORE_ERROR_CODES.nameConflict:
        return { description: t("nameConflict"), title: t("restoreFailed"), tone: "error" };
      case TRASH_RESTORE_ERROR_CODES.stale:
        return { description: t("checkTrash"), title: t("stale"), tone: "info" };
      default:
        return { description: t("checkTrash"), title: t("restoreFailed"), tone: "error" };
    }
  }

  async function restore(receipt: ListDeletionResult): Promise<FeedbackMessage> {
    try {
      await restoreList.mutateAsync({ deletedAt: receipt.deletedAt, listId: receipt.listId });
      return { title: t("restored"), tone: "success" };
    } catch (error) {
      return restoreFailure(error);
    }
  }

  function announceListDeleted({
    name,
    receipt,
    session,
  }: {
    name: string;
    receipt: ListDeletionResult;
    session: FeedbackSession;
  }) {
    const message: FeedbackMessage = { title: tToast("deleted"), tone: "success" };
    showRecoveryToast({
      action: {
        accessibleLabel: t("restoreList", { name }),
        label: t("restore"),
        pendingTitle: tCommon("pending.restoring"),
        run: () => restore(receipt),
      },
      durability: {
        entityType: "book_list",
        fallback: { ...message, description: t("inTrash") },
        kind: "trash",
      },
      message,
      session,
      targetKey: `list:${receipt.listId}`,
    });
  }

  return { announceListDeleted };
}
