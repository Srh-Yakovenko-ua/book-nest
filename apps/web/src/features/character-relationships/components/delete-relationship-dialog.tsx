"use client";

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

import { useDeleteRelationship } from "../api/use-delete-relationship";
import { useRelationshipEditable } from "../api/use-relationship-editable";
import { isRelationshipGone } from "../model/relationship-save-error";

type DeleteRelationshipDialogProps = {
  onClose: () => void;
  onCloseAutoFocus?: (event: Event) => void;
  onDeleted?: () => void;
  open: boolean;
  relationshipId: string;
};

export function DeleteRelationshipDialog({
  onClose,
  onCloseAutoFocus,
  onDeleted,
  open,
  relationshipId,
}: DeleteRelationshipDialogProps) {
  const t = useTranslations("relationships.deleteDialog");
  const tToast = useTranslations("relationships.toast");
  const tCommon = useTranslations("common");
  const deleteRelationship = useDeleteRelationship();
  const editable = useRelationshipEditable({
    enabled: open && deleteRelationship.isIdle,
    relationshipId,
  });
  const [rejected, setRejected] = useState(false);
  const relationship = editable.data;

  function currentPhase(): ConfirmationPhase {
    if (deleteRelationship.isPending) return { kind: "pending" };
    if (rejected) return { kind: "error", message: tToast("deleteError") };
    return { kind: "ready" };
  }

  function changeOpen(next: boolean) {
    if (next) return;
    setRejected(false);
    onClose();
  }

  function finishDeleted(session: FeedbackSession) {
    if (isFeedbackSessionCurrent(session)) onDeleted?.();
    onClose();
  }

  function settleFailure({ error, session }: { error: unknown; session: FeedbackSession }) {
    if (isRelationshipGone(error)) {
      if (isFeedbackSessionCurrent(session)) toast.warning(tToast("deletedElsewhere"));
      finishDeleted(session);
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

  async function confirmDelete() {
    const session = captureFeedbackSession();
    setRejected(false);
    try {
      await deleteRelationship.mutateAsync(relationshipId);
    } catch (error) {
      settleFailure({ error, session });
      return;
    }
    if (isFeedbackSessionCurrent(session)) toast.success(tToast("deleted"));
    finishDeleted(session);
  }

  return (
    <DestructiveConfirmation
      confirmLabel={t("confirmAction")}
      description={
        relationship === undefined
          ? t("descriptionUnknown")
          : t("description", {
              source: relationship.sourceCharacterName,
              target: relationship.targetCharacterName,
            })
      }
      onCloseAutoFocus={onCloseAutoFocus}
      onConfirm={confirmDelete}
      onOpenChange={changeOpen}
      open={open}
      pendingLabel={t("deleting")}
      phase={currentPhase()}
      title={t("confirmTitle")}
    >
      <div className="flex flex-col gap-2 text-sm">
        {relationship === undefined ? null : (
          <p className="text-foreground">
            {t("bookStates", { count: relationship.bookStates.length })}
          </p>
        )}
        <p className="font-medium text-foreground">{t("irreversible")}</p>
      </div>
    </DestructiveConfirmation>
  );
}
