"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { FormDialogFrame } from "@/components/form-dialog-frame";
import { useFormDialog } from "@/hooks/use-form-dialog";

import { CreateBookOrderForm, type CreateOrderView } from "./create-book-order-form";

export function CreateBookOrderDialog({
  onCreateBook,
  onOpenChange,
  open,
}: {
  onCreateBook: () => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) {
  const t = useTranslations("delivery.createOrder");
  const [view, setView] = useState<CreateOrderView>("form");
  const dialog = useFormDialog({
    onClose: () => {
      setView("form");
      onOpenChange(false);
    },
    open,
  });
  const isPicking = view === "books";

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={isPicking ? t("bookPicker.description") : t("description")}
      size="wide"
      title={isPicking ? t("bookPicker.title") : t("title")}
    >
      <CreateBookOrderForm
        {...dialog.form}
        onCreateBook={() => dialog.requestExit(onCreateBook)}
        onViewChange={setView}
        view={view}
      />
    </FormDialogFrame>
  );
}
