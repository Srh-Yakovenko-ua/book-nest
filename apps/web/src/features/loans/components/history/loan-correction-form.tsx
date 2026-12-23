"use client";

import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useRef } from "react";

import type { FormDialogControls } from "@/hooks/use-form-dialog";

import { FormBanner } from "@/components/form-banner";
import { FormDialogBody, FormDialogFooter, FormDialogForm } from "@/components/form-dialog-frame";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";

import type { useLoanCorrection } from "../../model/use-loan-correction";

type LoanCorrectionFormProps = Pick<FormDialogControls, "onCancel" | "onDraftChange"> & {
  children: ReactNode;
  correction: Pick<ReturnType<typeof useLoanCorrection>, "formError" | "hasLaterInput" | "outcome">;
  isDirty: boolean;
  onSubmit: () => void;
  submitCount: number;
};

export function LoanCorrectionForm({
  children,
  correction: { formError, hasLaterInput, outcome },
  isDirty,
  onCancel,
  onDraftChange,
  onSubmit,
  submitCount,
}: LoanCorrectionFormProps) {
  const t = useTranslations("common.form");
  const formRef = useRef<HTMLFormElement>(null);
  const isSubmitDisabled = !isDirty || outcome.isUnresolved;

  useReportCloseGuardDraft(onDraftChange, {
    isDirty,
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });
  useInvalidFieldFocus({ attempt: submitCount, containerRef: formRef, isBusy: outcome.isBusy });

  return (
    <FormDialogForm
      isBusy={outcome.isBusy}
      onSubmit={() => {
        if (!isSubmitDisabled) onSubmit();
      }}
      ref={formRef}
    >
      <FormDialogBody>
        {children}
        {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
        {hasLaterInput ? <FormBanner variant="warning">{t("laterInput")}</FormBanner> : null}
        <UnknownOutcomeNotice state={outcome.notice} />
      </FormDialogBody>
      <FormDialogFooter
        hint={isDirty ? undefined : t("noChanges")}
        isBusy={outcome.isBusy}
        isSubmitDisabled={isSubmitDisabled}
        onCancel={onCancel}
        submitLabel={t("save")}
      />
    </FormDialogForm>
  );
}
