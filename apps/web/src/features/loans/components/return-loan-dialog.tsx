"use client";

import type { LoanListItemView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { FormBanner } from "@/components/form-banner";
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogForm,
  FormDialogFrame,
} from "@/components/form-dialog-frame";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useReadFreshBook } from "@/features/books/api/use-book";
import { useBookMutationSync } from "@/features/books/api/use-book-mutation-sync";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { linkSavedToast } from "@/lib/recovery-feedback";

import { useReturnLoan } from "../api/use-loan-actions";
import { toLoanErrorKey } from "../model/loan-error";

type ReturnLoanDialogProps = {
  loan: LoanListItemView;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function ReturnLoanDialog({ loan, onOpenChange, open }: ReturnLoanDialogProps) {
  const t = useTranslations("loans.return");
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });
  const title = loan.book.title;
  const copy =
    loan.type === "borrowed_from_someone"
      ? { description: t("descriptionBorrowed"), title: t("titleBorrowed", { title }) }
      : { description: t("descriptionLent", { title }), title: t("titleLent") };

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={copy.description}
      size="standard"
      title={copy.title}
    >
      <ReturnLoanForm {...dialog.form} loan={loan} />
    </FormDialogFrame>
  );
}

function ReturnLoanForm({
  loan,
  onCancel,
  onDone,
  onDraftChange,
}: FormDialogControls & { loan: LoanListItemView }) {
  const t = useTranslations("loans.return");
  const tErrors = useTranslations("books.details.loan.errors");
  const returnLoan = useReturnLoan();
  const readFreshBook = useReadFreshBook();
  const syncBook = useBookMutationSync("loanChanged");
  const outcome = useSubmissionOutcome();
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const hasMessage = formError !== null || outcome.notice !== null;

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: false,
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });

  function explainRejection(error: unknown): string {
    const errorKey = toLoanErrorKey(error);
    return errorKey === "generic" ? t("error") : tErrors(errorKey);
  }

  function closeLoan() {
    if (outcome.isUnresolved) return;
    setFormError(null);
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) setFormError(explainRejection(error));
        else toast.error(explainRejection(error));
      },
      onSaved: ({ isMounted, result }) => {
        const successKey =
          loan.type === "borrowed_from_someone" ? "successBorrowed" : "successLent";
        linkSavedToast({
          toastId: toast.success(t(successKey, { title: loan.book.title })),
          write: result,
        });
        if (isMounted) onDone();
      },
      refreshVerified: () => syncBook(loan.book),
      verify: async () => (await readFreshBook(loan.book.id)).loanInfo === null,
      write: () => returnLoan.mutateAsync(loan.book.id),
    });
  }

  return (
    <FormDialogForm isBusy={outcome.isBusy} onSubmit={closeLoan}>
      <FormDialogBody className={hasMessage ? undefined : "p-0 sm:px-0"}>
        {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
        <UnknownOutcomeNotice state={outcome.notice} />
      </FormDialogBody>
      <FormDialogFooter
        isBusy={outcome.isBusy}
        isSubmitDisabled={outcome.isUnresolved}
        onCancel={onCancel}
        submitLabel={t("confirm")}
      />
    </FormDialogForm>
  );
}
