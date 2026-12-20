"use client";

import type { Nullable } from "@app/shared";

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

import { useRemoveRelationshipBookState } from "../api/use-remove-relationship-book-state";
import { isRelationshipGone } from "../model/relationship-save-error";

type RemoveRelationshipBookStateDialogProps = {
  bookId: string;
  bookTitle: Nullable<string>;
  onClose: () => void;
  onCloseAutoFocus?: (event: Event) => void;
  onRemoved: () => void;
  open: boolean;
  relationshipId: string;
};

export function RemoveRelationshipBookStateDialog({
  bookId,
  bookTitle,
  onClose,
  onCloseAutoFocus,
  onRemoved,
  open,
  relationshipId,
}: RemoveRelationshipBookStateDialogProps) {
  const t = useTranslations("relationships.removeBookStateDialog");
  const tToast = useTranslations("relationships.toast");
  const tCommon = useTranslations("common");
  const removeBookState = useRemoveRelationshipBookState();
  const [rejected, setRejected] = useState(false);

  function currentPhase(): ConfirmationPhase {
    if (removeBookState.isPending) return { kind: "pending" };
    if (rejected) return { kind: "error", message: tToast("removeBookStateError") };
    return { kind: "ready" };
  }

  function changeOpen(next: boolean) {
    if (next) return;
    setRejected(false);
    onClose();
  }

  function finishRemoved(session: FeedbackSession) {
    if (!isFeedbackSessionCurrent(session)) {
      onClose();
      return;
    }
    onRemoved();
  }

  function settleFailure({ error, session }: { error: unknown; session: FeedbackSession }) {
    if (isRelationshipGone(error)) {
      if (isFeedbackSessionCurrent(session)) toast.warning(tToast("bookStateGone"));
      finishRemoved(session);
      return;
    }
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

  async function confirmRemove() {
    const session = captureFeedbackSession();
    setRejected(false);
    try {
      await removeBookState.mutateAsync({ bookId, relationshipId });
    } catch (error) {
      settleFailure({ error, session });
      return;
    }
    if (isFeedbackSessionCurrent(session)) toast.success(tToast("bookStateRemoved"));
    finishRemoved(session);
  }

  return (
    <DestructiveConfirmation
      confirmLabel={t("confirmAction")}
      description={t("description")}
      onCloseAutoFocus={onCloseAutoFocus}
      onConfirm={confirmRemove}
      onOpenChange={changeOpen}
      open={open}
      pendingLabel={t("removing")}
      phase={currentPhase()}
      title={t("confirmTitle")}
    >
      <div className="flex flex-col gap-2 text-sm">
        {bookTitle === null ? null : (
          <p className="wrap-break-word text-foreground">{t("bookScope", { book: bookTitle })}</p>
        )}
        <p className="font-medium text-foreground">{t("irreversible")}</p>
      </div>
    </DestructiveConfirmation>
  );
}
