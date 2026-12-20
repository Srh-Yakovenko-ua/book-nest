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

import { useDeleteCharacterImpression } from "../api/use-delete-character-impression";

type DeleteCharacterImpressionDialogProps = {
  bookId: string;
  characterId: string;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
  onDeleted: () => void;
  open: boolean;
};

export function DeleteCharacterImpressionDialog({
  bookId,
  characterId,
  onClose,
  onCloseAutoFocus,
  onDeleted,
  open,
}: DeleteCharacterImpressionDialogProps) {
  const t = useTranslations("characters.page.hub.impressions");
  const tCommon = useTranslations("common");
  const deleteImpression = useDeleteCharacterImpression();
  const [rejected, setRejected] = useState(false);

  function currentPhase(): ConfirmationPhase {
    if (deleteImpression.isPending) return { kind: "pending" };
    if (rejected) return { kind: "error", message: t("toast.deleteError") };
    return { kind: "ready" };
  }

  function changeOpen(next: boolean) {
    if (next) return;
    setRejected(false);
    onClose();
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
    const session = captureFeedbackSession();
    setRejected(false);
    try {
      await deleteImpression.mutateAsync({ bookId, characterId });
    } catch (error) {
      settleFailure({ error, session });
      return;
    }
    if (!isFeedbackSessionCurrent(session)) {
      onClose();
      return;
    }
    toast.success(t("toast.deleted"));
    onDeleted();
  }

  return (
    <DestructiveConfirmation
      confirmLabel={t("delete.confirm")}
      description={t("delete.description")}
      onCloseAutoFocus={onCloseAutoFocus}
      onConfirm={confirmDelete}
      onOpenChange={changeOpen}
      open={open}
      pendingLabel={t("delete.deleting")}
      phase={currentPhase()}
      title={t("delete.title")}
    />
  );
}
