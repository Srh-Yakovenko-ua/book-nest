"use client";

import type { BookStoreLinkView } from "@app/shared";

import { useTranslations } from "next-intl";

import { FormDialogFrame } from "@/components/form-dialog-frame";
import { useFormDialog } from "@/hooks/use-form-dialog";

import { type StoreLinkBook, StoreLinkForm } from "./store-link-form";

type StoreLinkDialogProps = {
  book: StoreLinkBook;
  onOpenChange: (open: boolean) => void;
  open: boolean;
} & ({ link: BookStoreLinkView; mode: "edit" } | { mode: "create" });

export function StoreLinkDialog(props: StoreLinkDialogProps) {
  const { book, onOpenChange, open } = props;
  const t = useTranslations("booksToBuy.storeLinkDialog");
  const isEdit = props.mode === "edit";
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={isEdit ? t("editDescription") : t("addDescription")}
      size="standard"
      title={isEdit ? t("editTitle") : t("addTitle")}
    >
      <StoreLinkForm {...dialog.form} book={book} link={isEdit ? props.link : null} />
    </FormDialogFrame>
  );
}
