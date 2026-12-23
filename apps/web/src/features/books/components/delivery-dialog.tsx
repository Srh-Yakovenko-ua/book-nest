"use client";

import type { BookView, DeliveryView } from "@app/shared";

import { useTranslations } from "next-intl";

import { FormDialogFrame } from "@/components/form-dialog-frame";
import { useFormDialog } from "@/hooks/use-form-dialog";

import { DeliveryForm } from "./delivery-form";

type DeliveryDialogProps = {
  book: BookView;
  onOpenChange: (open: boolean) => void;
  open: boolean;
} & ({ delivery: DeliveryView; mode: "edit" } | { mode: "create"; onSuccess?: () => void });

export function DeliveryDialog(props: DeliveryDialogProps) {
  const { book, onOpenChange, open } = props;
  const isEdit = props.mode === "edit";
  const copy = isEdit ? "editDialog" : "createDialog";
  const t = useTranslations("books.details.delivery");
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={t(`${copy}.description`)}
      size="extended"
      title={t(`${copy}.title`)}
    >
      <DeliveryForm
        {...dialog.form}
        book={book}
        delivery={isEdit ? props.delivery : null}
        onSuccess={isEdit ? undefined : props.onSuccess}
      />
    </FormDialogFrame>
  );
}
