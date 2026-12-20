"use client";

import type { TimelineDeletionResult } from "@app/shared";

import { TIMELINE_ERROR_CODES, TRASH_RESTORE_ERROR_CODES } from "@app/shared";
import { useTranslations } from "next-intl";

import type { FeedbackMessage, FeedbackSession } from "@/lib/recovery-feedback";

import { classifyMutationError } from "@/lib/api-errors";
import { showRecoveryToast } from "@/lib/recovery-feedback";

import { useRestoreTimeline } from "../api/use-restore-timeline";

export type TimelineDeletionOutcome = { kind: "deleted" } | { kind: "moved"; targetName: string };

type DeletedTimelineAnnouncement = {
  bookId: string;
  name: string;
  outcome: TimelineDeletionOutcome;
  receipt: TimelineDeletionResult;
};

export function useTimelineDeletionFeedback() {
  const t = useTranslations("timeline.manage.deleteLine.feedback");
  const tToast = useTranslations("timeline.toast");
  const tCommon = useTranslations("common");
  const restoreTimeline = useRestoreTimeline();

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
      case TIMELINE_ERROR_CODES.duplicateName:
      case TRASH_RESTORE_ERROR_CODES.nameConflict:
        return { description: t("nameConflict"), title: t("restoreFailed"), tone: "error" };
      case TRASH_RESTORE_ERROR_CODES.alreadyActive:
        return { title: t("alreadyRestored"), tone: "info" };
      case TRASH_RESTORE_ERROR_CODES.stale:
        return { description: t("checkTrash"), title: t("stale"), tone: "info" };
      default:
        return { description: t("checkTrash"), title: t("restoreFailed"), tone: "error" };
    }
  }

  function restoredMessage(outcome: TimelineDeletionOutcome): FeedbackMessage {
    if (outcome.kind === "deleted") return { title: t("restored"), tone: "success" };
    return {
      description: t("eventsStay", { name: outcome.targetName }),
      title: t("restored"),
      tone: "success",
    };
  }

  async function restore({
    bookId,
    outcome,
    receipt,
  }: DeletedTimelineAnnouncement): Promise<FeedbackMessage> {
    try {
      await restoreTimeline.mutateAsync({
        bookId,
        expectedDeletedAt: receipt.deletedAt,
        timelineId: receipt.timelineId,
      });
      return restoredMessage(outcome);
    } catch (error) {
      return restoreFailure(error);
    }
  }

  function announceTimelineDeleted({
    session,
    ...announcement
  }: DeletedTimelineAnnouncement & { session: FeedbackSession }) {
    const { name, outcome, receipt } = announcement;
    const moved = outcome.kind === "moved";
    const message: FeedbackMessage = {
      title: moved ? t("movedDeleted") : tToast("lineDeleted"),
      tone: "success",
    };
    showRecoveryToast({
      action: {
        accessibleLabel: t("restoreAccessible", { name }),
        label: moved ? t("restoreLine") : t("restore"),
        pendingTitle: tCommon("pending.restoring"),
        run: () => restore(announcement),
      },
      durability: {
        entityType: "timeline",
        fallback: { ...message, description: moved ? t("inTrashEventsStay") : t("inTrash") },
        kind: "trash",
      },
      message,
      session,
      targetKey: `timeline:${receipt.timelineId}`,
    });
  }

  return { announceTimelineDeleted };
}
