"use client";

import type { LoanContactView, Nullable } from "@app/shared";

import { LOAN_CONTACT_ERROR_CODES } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { FormBanner } from "@/components/form-banner";
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogForm,
  FormDialogFrame,
} from "@/components/form-dialog-frame";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { applyMappedFieldErrors, isApiErrorCode } from "@/lib/api-errors";
import { linkSavedToast } from "@/lib/recovery-feedback";

import type { LoanContactFormValues } from "../../model/loan-contact-form";

import { readFreshLoanContact } from "../../api/read-fresh-loan-contact";
import { useUpdatedLoanContactSync, useUpdateLoanContact } from "../../api/use-update-loan-contact";
import { buildLoanContactFormSchema, toLoanContactPatch } from "../../model/loan-contact-form";
import { LoanContactFields } from "./loan-contact-fields";

type EditLoanContactDialogProps = {
  contact: LoanContactView;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function EditLoanContactDialog({ contact, onOpenChange, open }: EditLoanContactDialogProps) {
  const t = useTranslations("loans.contactDrawer.edit");
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={t("description")}
      size="standard"
      title={t("title")}
    >
      <EditLoanContactForm {...dialog.form} contact={contact} />
    </FormDialogFrame>
  );
}

function contactFormValues({ contact, name }: LoanContactView): LoanContactFormValues {
  return { contact: contact ?? "", name };
}

function EditLoanContactForm({
  contact,
  onCancel,
  onDone,
  onDraftChange,
}: FormDialogControls & { contact: LoanContactView }) {
  const t = useTranslations("loans.contactDrawer.edit");
  const tForm = useTranslations("common.form");
  const updateContact = useUpdateLoanContact();
  const syncContact = useUpdatedLoanContactSync();
  const outcome = useSubmissionOutcome();
  const formRef = useRef<HTMLFormElement>(null);
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [hasLaterInput, setHasLaterInput] = useState(false);
  const [baseline, setBaseline] = useState(() => contactFormValues(contact));

  const form = useForm<LoanContactFormValues>({
    defaultValues: baseline,
    mode: "onTouched",
    resolver: zodResolver(
      buildLoanContactFormSchema({
        contactInvalid: t("errors.contactInvalid"),
        nameInvalid: t("errors.nameInvalid"),
      }),
    ),
    shouldFocusError: false,
  });
  const {
    control,
    formState: { errors, submitCount },
    getValues,
    handleSubmit,
    register,
    setError,
  } = form;
  const current = { ...baseline, ...useWatch({ control }) };
  const isDirty = toLoanContactPatch({ baseline, current }) !== null;

  useReportCloseGuardDraft(onDraftChange, {
    isDirty,
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });
  useInvalidFieldFocus({ attempt: submitCount, containerRef: formRef, isBusy: outcome.isBusy });

  function explainRejection(error: unknown) {
    if (isApiErrorCode(error, LOAN_CONTACT_ERROR_CODES.duplicateName)) {
      setError("name", { message: t("errors.duplicateName"), type: "server" });
      return;
    }
    if (isApiErrorCode(error, LOAN_CONTACT_ERROR_CODES.archivedName)) {
      setError("name", { message: t("errors.archivedName"), type: "server" });
      return;
    }
    if (isApiErrorCode(error, LOAN_CONTACT_ERROR_CODES.notFound)) {
      setFormError(tForm("errors.gone"));
      return;
    }
    const { isFullyHandled } = applyMappedFieldErrors({
      error,
      form,
      targetOf: ({ field }) => {
        if (field === "name") return { message: t("errors.nameInvalid"), path: field };
        if (field === "contact") return { message: t("errors.contactInvalid"), path: field };
        return null;
      },
    });
    if (!isFullyHandled) setFormError(tForm("errors.fallback"));
  }

  function save(values: LoanContactFormValues) {
    if (outcome.isUnresolved) return;
    const payload = toLoanContactPatch({ baseline, current: values });
    if (payload === null) return;
    setFormError(null);
    setHasLaterInput(false);
    let verifiedContact: Nullable<LoanContactView> = null;
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) explainRejection(error);
        else toast.error(t("errors.generic"));
      },
      onSaved: ({ hasLaterInput: isEditedSince, isMounted, result }) => {
        linkSavedToast({ toastId: toast.success(t("success")), write: result });
        if (!isMounted) return;
        if (!isEditedSince) {
          onDone();
          return;
        }
        setBaseline(values);
        setHasLaterInput(true);
      },
      readInput: () => getValues(),
      refreshVerified: () => {
        if (verifiedContact !== null) syncContact(verifiedContact);
      },
      verify: async () => {
        verifiedContact = await readFreshLoanContact(contact.id);
        const saved = contactFormValues(verifiedContact);
        const expected = {
          contact: payload.contact === undefined ? saved.contact : values.contact,
          name: payload.name === undefined ? saved.name : values.name,
        };
        return toLoanContactPatch({ baseline: saved, current: expected }) === null;
      },
      write: () => updateContact.mutateAsync({ contactId: contact.id, payload }),
    });
  }

  return (
    <FormDialogForm
      isBusy={outcome.isBusy}
      onSubmit={(event) => void handleSubmit(save)(event)}
      ref={formRef}
    >
      <FormDialogBody>
        <LoanContactFields errors={errors} register={register} />
        {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
        {hasLaterInput ? <FormBanner variant="success">{tForm("laterInput")}</FormBanner> : null}
        <UnknownOutcomeNotice state={outcome.notice} />
      </FormDialogBody>
      <FormDialogFooter
        hint={isDirty ? undefined : tForm("noChanges")}
        isBusy={outcome.isBusy}
        isSubmitDisabled={!isDirty || outcome.isUnresolved}
        onCancel={onCancel}
        submitLabel={tForm("save")}
      />
    </FormDialogForm>
  );
}
