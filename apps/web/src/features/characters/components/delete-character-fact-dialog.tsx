"use client";

import type { CharacterFactView } from "@app/shared";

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

import type { CharacterFactsScope } from "../api/character-keys";

import { isCharacterFactGone } from "../api/character-fact-mutation-effects";
import { useDeleteCharacterFact } from "../api/use-delete-character-fact";

type DeleteCharacterFactDialogProps = {
  fact: CharacterFactView;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
  onDeleted: () => void;
  open: boolean;
  scope: CharacterFactsScope;
};

export function DeleteCharacterFactDialog({
  fact,
  onClose,
  onCloseAutoFocus,
  onDeleted,
  open,
  scope,
}: DeleteCharacterFactDialogProps) {
  const t = useTranslations("characters.facts.deleteDialog");
  const tToast = useTranslations("characters.facts.toast");
  const tCommon = useTranslations("common");
  const deleteFact = useDeleteCharacterFact();
  const [rejected, setRejected] = useState(false);

  function currentPhase(): ConfirmationPhase {
    if (deleteFact.isPending) return { kind: "pending" };
    if (rejected) return { kind: "error", message: tToast("deleteError") };
    return { kind: "ready" };
  }

  function changeOpen(next: boolean) {
    if (next) return;
    setRejected(false);
    onClose();
  }

  function finishDeleted(session: FeedbackSession) {
    if (!isFeedbackSessionCurrent(session)) {
      onClose();
      return;
    }
    onDeleted();
  }

  function settleFailure({ error, session }: { error: unknown; session: FeedbackSession }) {
    if (isCharacterFactGone(error)) {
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
      await deleteFact.mutateAsync({ ...scope, factId: fact.id });
    } catch (error) {
      settleFailure({ error, session });
      return;
    }
    if (isFeedbackSessionCurrent(session)) toast.success(tToast("deleted"));
    finishDeleted(session);
  }

  return (
    <DestructiveConfirmation
      confirmLabel={t("confirm")}
      description={t("description", { title: fact.title })}
      onCloseAutoFocus={onCloseAutoFocus}
      onConfirm={confirmDelete}
      onOpenChange={changeOpen}
      open={open}
      pendingLabel={t("deleting")}
      phase={currentPhase()}
      title={t("title")}
    />
  );
}
