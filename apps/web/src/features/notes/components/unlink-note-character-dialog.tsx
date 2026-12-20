"use client";

import { useTranslations } from "next-intl";

import type { ConfirmationPhase } from "@/components/destructive-confirmation";

import { DestructiveConfirmation } from "@/components/destructive-confirmation";

type UnlinkNoteCharacterDialogProps = {
  onCloseAutoFocus: (event: Event) => void;
  onConfirm: () => Promise<void>;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  phase: ConfirmationPhase;
};

export function UnlinkNoteCharacterDialog({
  onCloseAutoFocus,
  onConfirm,
  onOpenChange,
  open,
  phase,
}: UnlinkNoteCharacterDialogProps) {
  const t = useTranslations("notes.unlinkDialog");

  return (
    <DestructiveConfirmation
      actionVariant="default"
      confirmLabel={t("confirmAction")}
      description={t("description")}
      onCloseAutoFocus={onCloseAutoFocus}
      onConfirm={onConfirm}
      onOpenChange={onOpenChange}
      open={open}
      pendingLabel={t("unlinking")}
      phase={phase}
      title={t("confirmTitle")}
    />
  );
}
