"use client";

import { CHARACTER_ERROR_CODES } from "@app/shared";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import type { ConfirmationPhase } from "@/components/destructive-confirmation";
import type { FeedbackSession } from "@/lib/recovery-feedback";

import { DestructiveConfirmation } from "@/components/destructive-confirmation";
import { classifyMutationError, isApiErrorCode } from "@/lib/api-errors";
import { assertNever } from "@/lib/assert-never";
import {
  captureFeedbackSession,
  isFeedbackSessionCurrent,
  showUnknownOutcome,
} from "@/lib/recovery-feedback";

import type { CharacterFactsScope } from "../api/character-keys";

import { useUnlinkCharacter } from "../api/use-unlink-character";
import { useUnlinkPreview } from "../api/use-unlink-preview";
import { UnlinkImpact } from "./unlink-facts-impact";

type SubmitState = { kind: "failed" } | { kind: "idle" } | { kind: "impactChanged" };

const IDLE: SubmitState = { kind: "idle" };

type UnlinkCharacterDialogProps = {
  names: UnlinkCharacterNames;
  onCloseAutoFocus?: (event: Event) => void;
  onOpenChange: (open: boolean) => void;
  onUnlinked: () => void;
  open: boolean;
  scope: CharacterFactsScope;
};

type UnlinkCharacterNames = {
  book: string;
  character: string;
};

export function UnlinkCharacterDialog({
  names,
  onCloseAutoFocus,
  onOpenChange,
  onUnlinked,
  open,
  scope,
}: UnlinkCharacterDialogProps) {
  const t = useTranslations("characters.unlink");
  const tToast = useTranslations("characters.toast");
  const tCommon = useTranslations("common");
  const unlinkCharacter = useUnlinkCharacter();
  const [submitState, setSubmitState] = useState<SubmitState>(IDLE);
  const preview = useUnlinkPreview({
    ...scope,
    enabled: open && !unlinkCharacter.isPending,
    freshUntilInvalidated: isApiErrorCode(
      unlinkCharacter.error,
      CHARACTER_ERROR_CODES.impactChanged,
    ),
  });
  const previewLoading = preview.isFetching || preview.isPending;

  function currentPhase(): ConfirmationPhase {
    if (unlinkCharacter.isPending) return { kind: "pending" };
    if (previewLoading) return { kind: "preview-loading" };
    if (preview.isError) {
      return { kind: "preview-error", onRetryPreview: () => void preview.refetch() };
    }
    switch (submitState.kind) {
      case "failed":
        return { kind: "error", message: tToast("unlinkError") };
      case "idle":
        return { kind: "ready" };
      case "impactChanged":
        return { kind: "error", message: t("impactChanged") };
      default:
        return assertNever(submitState);
    }
  }

  function changeOpen(next: boolean) {
    if (!next) {
      setSubmitState(IDLE);
      unlinkCharacter.reset();
    }
    onOpenChange(next);
  }

  function settleFailure({ error, session }: { error: unknown; session: FeedbackSession }) {
    if (!isFeedbackSessionCurrent(session)) {
      changeOpen(false);
      return;
    }
    const failure = classifyMutationError(error);
    if (failure.kind === "unknown") {
      changeOpen(false);
      showUnknownOutcome({
        description: tCommon("outcome.unknownDescription"),
        session,
        title: tCommon("outcome.unknownTitle"),
      });
      return;
    }
    if (failure.error.code === CHARACTER_ERROR_CODES.impactChanged) {
      setSubmitState({ kind: "impactChanged" });
      return;
    }
    setSubmitState({ kind: "failed" });
  }

  async function confirmUnlink() {
    const consented = preview.data;
    if (consented === undefined) return;
    const session = captureFeedbackSession();
    setSubmitState(IDLE);
    try {
      await unlinkCharacter.mutateAsync({ ...scope, expectedImpact: consented.expectedImpact });
    } catch (error) {
      settleFailure({ error, session });
      return;
    }
    if (!isFeedbackSessionCurrent(session)) {
      changeOpen(false);
      return;
    }
    toast.success(tToast("unlinked"));
    onUnlinked();
  }

  return (
    <DestructiveConfirmation
      confirmLabel={t("confirmAction")}
      description={t("scope", { book: names.book, character: names.character })}
      onCloseAutoFocus={onCloseAutoFocus}
      onConfirm={confirmUnlink}
      onOpenChange={changeOpen}
      open={open}
      pendingLabel={t("unlinking")}
      phase={currentPhase()}
      size="impact"
      title={t("confirmTitle")}
    >
      {previewLoading || preview.data === undefined ? null : (
        <UnlinkImpact preview={preview.data} />
      )}
    </DestructiveConfirmation>
  );
}
