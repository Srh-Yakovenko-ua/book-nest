"use client";

import type { BookView } from "@app/shared";

import { useTranslations } from "next-intl";

import { FormDialogFrame } from "@/components/form-dialog-frame";
import { useFormDialog } from "@/hooks/use-form-dialog";

import { UpdateReadingProgressForm } from "./update-reading-progress-form";

type UpdateReadingProgressDialogProps = {
  book: BookView;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
  open: boolean;
};

export function UpdateReadingProgressDialog({
  book,
  onOpenChange,
  onSuccess,
  open,
}: UpdateReadingProgressDialogProps) {
  const t = useTranslations("books.details.reading.updateDialog");
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={t("description")}
      size="extended"
      title={t("title")}
    >
      <UpdateReadingProgressForm {...dialog.form} book={book} key={book.id} onSuccess={onSuccess} />
    </FormDialogFrame>
  );
}
