"use client";

import type { BookView } from "@app/shared";

import { useTranslations } from "next-intl";

import { FormDialogFrame } from "@/components/form-dialog-frame";
import { useFormDialog } from "@/hooks/use-form-dialog";

import type { ReadingFormIntent } from "../model/book-reading-action";

import { ChangeReadingStatusForm } from "./change-reading-status-form";

type ChangeReadingStatusDialogProps = {
  book: BookView;
  intent?: ReadingFormIntent;
  onCloseAutoFocus?: (event: Event) => void;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
  open: boolean;
};

export function ChangeReadingStatusDialog({
  book,
  intent = "editStatus",
  onCloseAutoFocus,
  onOpenChange,
  onSuccess,
  open,
}: ChangeReadingStatusDialogProps) {
  const t = useTranslations("books.details.reading.intents");
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={book.title}
      onCloseAutoFocus={onCloseAutoFocus}
      size="extended"
      title={t(intent)}
    >
      <ChangeReadingStatusForm
        {...dialog.form}
        book={book}
        intent={intent}
        key={`${book.id}:${intent}`}
        onSuccess={onSuccess}
      />
    </FormDialogFrame>
  );
}
