"use client";

import type { Nullable, TimelineEventView } from "@app/shared";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import type { ConfirmationPhase } from "@/components/destructive-confirmation";
import type { FeedbackSession } from "@/lib/recovery-feedback";

import { DestructiveConfirmation } from "@/components/destructive-confirmation";
import { classifyMutationError } from "@/lib/api-errors";
import {
  captureFeedbackSession,
  isFeedbackSessionCurrent,
  showUnknownOutcome,
} from "@/lib/recovery-feedback";

import { useDeleteTimelineEvent } from "../api/use-delete-timeline-event";

type DeleteEventDialogProps = {
  bookId: string;
  event: Nullable<TimelineEventView>;
  isMasked: boolean;
  onDeleted: (eventId: string) => void;
  onOpenChange: (open: boolean) => void;
};

export function DeleteEventDialog({
  bookId,
  event,
  isMasked,
  onDeleted,
  onOpenChange,
}: DeleteEventDialogProps) {
  const t = useTranslations("timeline.deleteDialog");
  const tToast = useTranslations("timeline.toast");
  const tCommon = useTranslations("common");
  const deleteEvent = useDeleteTimelineEvent();
  const [rejected, setRejected] = useState(false);

  function currentPhase(): ConfirmationPhase {
    if (deleteEvent.isPending) return { kind: "pending" };
    if (rejected) return { kind: "error", message: tToast("deleteError") };
    return { kind: "ready" };
  }

  function changeOpen(next: boolean) {
    if (!next) setRejected(false);
    onOpenChange(next);
  }

  function settleFailure({ error, session }: { error: unknown; session: FeedbackSession }) {
    if (classifyMutationError(error).kind === "rejected") {
      setRejected(true);
      return;
    }
    changeOpen(false);
    showUnknownOutcome({
      description: tCommon("outcome.unknownDescription"),
      session,
      title: tCommon("outcome.unknownTitle"),
    });
  }

  async function confirmDelete() {
    if (event === null) return;
    const session = captureFeedbackSession();
    setRejected(false);
    try {
      await deleteEvent.mutateAsync({ bookId, eventId: event.id });
    } catch (error) {
      settleFailure({ error, session });
      return;
    }
    onDeleted(event.id);
    if (isFeedbackSessionCurrent(session)) toast.success(tToast("deleted"));
    changeOpen(false);
  }

  return (
    <DestructiveConfirmation
      confirmLabel={t("confirmAction")}
      description={
        isMasked || event === null
          ? t("description")
          : t("namedDescription", { title: event.title })
      }
      onConfirm={confirmDelete}
      onOpenChange={changeOpen}
      open={event !== null}
      pendingLabel={tCommon("pending.deleting")}
      phase={currentPhase()}
      title={t("title")}
    />
  );
}
