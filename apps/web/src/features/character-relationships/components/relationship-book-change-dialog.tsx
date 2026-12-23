"use client";

import { useTranslations } from "next-intl";

import { DiscardChangesDialog } from "@/components/discard-changes-dialog";

type RelationshipBookChangeDialogProps = {
  onCancel: () => void;
  onCloseAutoFocus: (event: Event) => void;
  onConfirm: () => void;
  open: boolean;
};

export function RelationshipBookChangeDialog({
  onCancel,
  onCloseAutoFocus,
  onConfirm,
  open,
}: RelationshipBookChangeDialogProps) {
  const t = useTranslations("relationships.editor.book.changeConfirm");

  return (
    <DiscardChangesDialog
      cancelLabel={t("cancel")}
      confirmLabel={t("confirm")}
      description={t("description")}
      onCloseAutoFocus={onCloseAutoFocus}
      onConfirm={onConfirm}
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
      open={open}
      title={t("title")}
    />
  );
}
