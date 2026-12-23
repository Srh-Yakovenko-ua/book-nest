"use client";

import type { LoanListItemView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { useWatch } from "react-hook-form";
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
import { useProfileTimeZone } from "@/features/settings";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { todayIsoDay } from "@/lib/iso-day";
import { linkSavedToast } from "@/lib/recovery-feedback";

import type { LoanFormValues } from "../model/loan-form";

import { useEditLoan } from "../api/use-loan-actions";
import { restoreLoanTriggerFocus } from "../model/loan-focus";
import { carriesLoanTerms, storedLoanValues, toLoanPatch } from "../model/loan-form";
import { LOAN_PAGES } from "../model/loan-pages";
import { useLoanForm } from "../model/use-loan-form";
import { useLoanRejection } from "../model/use-loan-rejection";
import { LoanContactField } from "./loan-contact-field";
import { LoanTermsFields } from "./loan-terms-fields";

type EditLoanDialogProps = {
  loan: LoanListItemView;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function EditLoanDialog({ loan, onOpenChange, open }: EditLoanDialogProps) {
  const t = useTranslations("loans.edit");
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={t("description")}
      onCloseAutoFocus={(event) => restoreLoanTriggerFocus(event, loan.id)}
      size="standard"
      title={t("title")}
    >
      <EditLoanForm {...dialog.form} loan={loan} />
    </FormDialogFrame>
  );
}

function EditLoanForm({
  loan,
  onCancel,
  onDone,
  onDraftChange,
}: FormDialogControls & { loan: LoanListItemView }) {
  const t = useTranslations("books.details.loan.errors");
  const tForm = useTranslations("common.form");
  const { direction } = LOAN_PAGES[loan.type];
  const today = todayIsoDay(useProfileTimeZone());
  const editLoan = useEditLoan();
  const readFreshBook = useReadFreshBook();
  const syncBook = useBookMutationSync("loanChanged");
  const explainRejection = useLoanRejection();
  const outcome = useSubmissionOutcome();
  const formRef = useRef<HTMLFormElement>(null);
  const [baseline, setBaseline] = useState(() => storedLoanValues(loan));
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [hasLaterInput, setHasLaterInput] = useState(false);
  const [newContactName, setNewContactName] = useState<Nullable<string>>(null);
  const form = useLoanForm({ defaults: baseline, isLoanDateRequired: false, today });
  const {
    control,
    formState: { submitCount },
    getValues,
    handleSubmit,
  } = form;
  const current = { ...baseline, ...useWatch({ control }) };
  const isDirty = toLoanPatch({ baseline, current }) !== null;
  const isSubmitDisabled = !isDirty || newContactName !== null || outcome.isUnresolved;

  useReportCloseGuardDraft(onDraftChange, {
    isDirty,
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });
  useInvalidFieldFocus({ attempt: submitCount, containerRef: formRef, isBusy: outcome.isBusy });

  function save(values: LoanFormValues) {
    const patch = toLoanPatch({ baseline, current: values });
    if (patch === null) return;
    setFormError(null);
    setHasLaterInput(false);
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) setFormError(explainRejection({ error, form, isContactFixed: false }));
        else toast.error(t("generic"));
      },
      onSaved: ({ hasLaterInput: isEditedSince, isMounted, result }) => {
        if (!isMounted) {
          linkSavedToast({ toastId: toast.success(tForm("changesSaved")), write: result });
          return;
        }
        if (!isEditedSince) {
          onDone();
          return;
        }
        setBaseline(values);
        setHasLaterInput(true);
      },
      readInput: () => getValues(),
      refreshVerified: () => syncBook(loan.book),
      verify: async () => {
        const { loanInfo } = await readFreshBook(loan.book.id);
        return carriesLoanTerms({ loan: loanInfo, terms: patch });
      },
      write: () => editLoan.mutateAsync({ id: loan.book.id, payload: patch }),
    });
  }

  return (
    <FormDialogForm
      isBusy={outcome.isBusy}
      onSubmit={(event) => {
        if (!isSubmitDisabled) void handleSubmit(save)(event);
      }}
      ref={formRef}
    >
      <FormDialogBody>
        <LoanContactField
          direction={direction}
          form={form}
          newContactName={newContactName}
          onNewContactNameChange={setNewContactName}
        />
        <LoanTermsFields
          direction={direction}
          form={form}
          isLoanDateRequired={false}
          today={today}
        />
        {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
        {hasLaterInput ? <FormBanner variant="warning">{tForm("laterInput")}</FormBanner> : null}
        <UnknownOutcomeNotice state={outcome.notice} />
      </FormDialogBody>
      <FormDialogFooter
        hint={isDirty ? undefined : tForm("noChanges")}
        isBusy={outcome.isBusy}
        isSubmitDisabled={isSubmitDisabled}
        onCancel={onCancel}
        submitLabel={tForm("save")}
      />
    </FormDialogForm>
  );
}
