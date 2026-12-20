"use client";

import { useTranslations } from "next-intl";

import type { ConfirmationPhase } from "@/components/destructive-confirmation";

import { DestructiveConfirmation } from "@/components/destructive-confirmation";

type DeleteQuoteDialogProps = {
  onCloseAutoFocus: (event: Event) => void;
  onConfirm: () => Promise<void>;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  phase: ConfirmationPhase;
};

export function DeleteQuoteDialog({
  onCloseAutoFocus,
  onConfirm,
  onOpenChange,
  open,
  phase,
}: DeleteQuoteDialogProps) {
  const t = useTranslations("quotes.delete");
  const tCommon = useTranslations("common");

  return (
    <DestructiveConfirmation
      confirmLabel={t("confirm")}
      description={t("description")}
      onCloseAutoFocus={onCloseAutoFocus}
      onConfirm={onConfirm}
      onOpenChange={onOpenChange}
      open={open}
      pendingLabel={tCommon("pending.deleting")}
      phase={phase}
      title={t("title")}
    />
  );
}
