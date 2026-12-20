"use client";

import type { QuoteDeletionResult } from "@app/shared";

import { TRASH_RESTORE_ERROR_CODES } from "@app/shared";
import { useTranslations } from "next-intl";

import type { FeedbackMessage, FeedbackSession } from "@/lib/recovery-feedback";

import { classifyMutationError } from "@/lib/api-errors";
import { showRecoveryToast } from "@/lib/recovery-feedback";

import { useRestoreQuote } from "../api/use-quote-mutations";

export function useQuoteDeletionFeedback() {
  const t = useTranslations("quotes.delete");
  const tCommon = useTranslations("common");
  const restoreQuote = useRestoreQuote();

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
    bookId,
    receipt,
  }: {
    bookId: string;
    receipt: QuoteDeletionResult;
  }): Promise<FeedbackMessage> {
    try {
      await restoreQuote.mutateAsync({ bookId, receipt });
      return { title: t("restored"), tone: "success" };
    } catch (error) {
      return restoreFailure(error);
    }
  }

  function announceQuoteDeleted({
    bookId,
    receipt,
    session,
  }: {
    bookId: string;
    receipt: QuoteDeletionResult;
    session: FeedbackSession;
  }) {
    const message: FeedbackMessage = { title: t("success"), tone: "success" };
    showRecoveryToast({
      action: {
        accessibleLabel: t("restoreQuote"),
        label: t("restore"),
        pendingTitle: tCommon("pending.restoring"),
        run: () => restore({ bookId, receipt }),
      },
      durability: {
        entityType: "quote",
        fallback: { ...message, description: t("inTrash") },
        kind: "trash",
      },
      message,
      session,
      targetKey: `quote:${receipt.quoteId}`,
    });
  }

  return { announceQuoteDeleted };
}
