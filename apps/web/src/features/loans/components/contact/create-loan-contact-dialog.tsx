"use client";

import { useTranslations } from "next-intl";

import { FormDialogFrame } from "@/components/form-dialog-frame";
import { useFormDialog } from "@/hooks/use-form-dialog";

import type { LoanContactConflictAction, LoanContactResolution } from "./create-loan-contact-form";

import { CreateLoanContactForm } from "./create-loan-contact-form";

type CreateLoanContactDialogProps = {
  conflictAction: LoanContactConflictAction;
  initialName?: string;
  onCloseAutoFocus?: (event: Event) => void;
  onOpenChange: (open: boolean) => void;
  onResolved: (resolution: LoanContactResolution) => void;
  open: boolean;
};

export function CreateLoanContactDialog({
  conflictAction,
  initialName,
  onCloseAutoFocus,
  onOpenChange,
  onResolved,
  open,
}: CreateLoanContactDialogProps) {
  const t = useTranslations("loans.contactCreate");
  const { form, frame } = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...frame}
      description={t("description")}
      onCloseAutoFocus={onCloseAutoFocus}
      size="standard"
      title={t("title")}
    >
      <CreateLoanContactForm
        conflictAction={conflictAction}
        initialName={initialName ?? ""}
        onCancel={form.onCancel}
        onDraftChange={form.onDraftChange}
        onResolved={onResolved}
      />
    </FormDialogFrame>
  );
}
