"use client";

import type { SeriesDeletionResult } from "@app/shared";

import { TRASH_RESTORE_ERROR_CODES } from "@app/shared";
import { useTranslations } from "next-intl";

import type { FeedbackMessage, FeedbackSession } from "@/lib/recovery-feedback";

import { classifyMutationError } from "@/lib/api-errors";
import { showRecoveryToast } from "@/lib/recovery-feedback";

import { useRestoreSeries } from "../api/use-restore-series";

export function useSeriesDeletionFeedback() {
  const t = useTranslations("series.deleteFeedback");
  const tCommon = useTranslations("common");
  const restoreSeries = useRestoreSeries();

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

  async function restore(receipt: SeriesDeletionResult): Promise<FeedbackMessage> {
    try {
      await restoreSeries.mutateAsync({ deletedAt: receipt.deletedAt, seriesId: receipt.seriesId });
      return { title: t("restored"), tone: "success" };
    } catch (error) {
      return restoreFailure(error);
    }
  }

  function announceSeriesDeleted({
    name,
    receipt,
    session,
  }: {
    name: string;
    receipt: SeriesDeletionResult;
    session: FeedbackSession;
  }) {
    const message: FeedbackMessage = { title: t("deleted"), tone: "success" };
    showRecoveryToast({
      action: {
        accessibleLabel: t("restoreSeries", { name }),
        label: t("restore"),
        pendingTitle: tCommon("pending.restoring"),
        run: () => restore(receipt),
      },
      durability: {
        entityType: "series",
        fallback: { ...message, description: t("inTrash") },
        kind: "trash",
      },
      message,
      session,
      targetKey: `series:${receipt.seriesId}`,
    });
  }

  return { announceSeriesDeleted };
}
