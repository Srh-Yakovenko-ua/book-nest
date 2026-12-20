"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import type { ConfirmationPhase } from "@/components/destructive-confirmation";

import { DestructiveConfirmation } from "@/components/destructive-confirmation";
import { classifyMutationError } from "@/lib/api-errors";
import { showUnknownOutcome } from "@/lib/recovery-feedback";

import type { CharacterFactsScope } from "../api/character-keys";

import { useUnlinkCharacter } from "../api/use-unlink-character";
import { useUnlinkPreview } from "../api/use-unlink-preview";
import { UnlinkImpact } from "./unlink-facts-impact";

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
  const [rejected, setRejected] = useState(false);
  const preview = useUnlinkPreview({ ...scope, enabled: open && !unlinkCharacter.isPending });
  const previewLoading = preview.isFetching || preview.isPending;

  function currentPhase(): ConfirmationPhase {
    if (unlinkCharacter.isPending) return { kind: "pending" };
    if (previewLoading) return { kind: "preview-loading" };
    if (preview.isError) {
      return { kind: "preview-error", onRetryPreview: () => void preview.refetch() };
    }
    if (rejected) return { kind: "error", message: tToast("unlinkError") };
    return { kind: "ready" };
  }

  function changeOpen(next: boolean) {
    if (!next) setRejected(false);
    onOpenChange(next);
  }

  function settleFailure(error: unknown) {
    if (classifyMutationError(error).kind === "rejected") {
      setRejected(true);
      return;
    }
    changeOpen(false);
    showUnknownOutcome({
      description: tCommon("outcome.unknownDescription"),
      title: tCommon("outcome.unknownTitle"),
    });
  }

  async function confirmUnlink() {
    setRejected(false);
    try {
      await unlinkCharacter.mutateAsync(scope);
    } catch (error) {
      settleFailure(error);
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
