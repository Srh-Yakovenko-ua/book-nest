"use client";

import { useTranslations } from "next-intl";

import { DiscardChangesDialog } from "@/components/discard-changes-dialog";

type FormBookChangeDialogProps = {
  bookFieldSelector: string;
  onConfirm: () => void;
  onKeep: () => void;
  open: boolean;
};

export function FormBookChangeDialog({
  bookFieldSelector,
  onConfirm,
  onKeep,
  open,
}: FormBookChangeDialogProps) {
  const t = useTranslations("common.form.branch.book");

  return (
    <DiscardChangesDialog
      cancelLabel={t("cancel")}
      confirmLabel={t("confirm")}
      description={t("description")}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        document.querySelector<HTMLElement>(bookFieldSelector)?.focus();
      }}
      onConfirm={onConfirm}
      onOpenChange={(next) => {
        if (!next) onKeep();
      }}
      open={open}
      title={t("title")}
    />
  );
}
