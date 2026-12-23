"use client";

import type { LoanContactView, Nullable } from "@app/shared";

import { LOAN_CONTACT_ERROR_CODES } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import type { FormDialogControls } from "@/hooks/use-form-dialog";

import { FormBanner } from "@/components/form-banner";
import { FormDialogBody, FormDialogFooter, FormDialogForm } from "@/components/form-dialog-frame";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { applyMappedFieldErrors } from "@/lib/api-errors";
import { captureSession, isCurrentSession } from "@/lib/auth-bridge";
import { ApiError } from "@/lib/http-client";

import type { LoanContactFormValues } from "../../model/loan-contact-form";

import { findLoanContactByName } from "../../api/find-loan-contact-by-name";
import { useCreateLoanContact } from "../../api/use-create-loan-contact";
import { useLoanContactMutationSync } from "../../api/use-loan-contact-sync";
import { useRestoreLoanContact } from "../../api/use-restore-loan-contact";
import {
  buildLoanContactFormSchema,
  toLoanContactPatch,
  toLoanContactPayload,
} from "../../model/loan-contact-form";
import { LoanContactFields } from "./loan-contact-fields";

export type LoanContactConflictAction = "open" | "select";

export type LoanContactResolution = {
  contact: LoanContactView;
  kind: "created" | "existing" | "restored";
};

type CreateLoanContactFormProps = Pick<FormDialogControls, "onCancel" | "onDraftChange"> & {
  conflictAction: LoanContactConflictAction;
  initialName: string;
  onResolved: (resolution: LoanContactResolution) => void;
};

type LoanContactConflict = {
  contact: LoanContactView;
  kind: "archived" | "duplicate";
};

export function CreateLoanContactForm({
  conflictAction,
  initialName,
  onCancel,
  onDraftChange,
  onResolved,
}: CreateLoanContactFormProps) {
  const t = useTranslations("loans.contactCreate");
  const tPage = useTranslations("loans.contactsPage.create");
  const tForm = useTranslations("common.form.errors");
  const createContact = useCreateLoanContact();
  const restoreContact = useRestoreLoanContact();
  const syncRestoredContact = useLoanContactMutationSync();
  const outcome = useSubmissionOutcome();
  const formRef = useRef<HTMLFormElement>(null);
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [conflict, setConflict] = useState<Nullable<LoanContactConflict>>(null);
  const [baseline] = useState<LoanContactFormValues>(() => ({ contact: "", name: initialName }));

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
  const isBusy = outcome.isBusy || restoreContact.isPending;

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: toLoanContactPatch({ baseline, current }) !== null,
    isPending: isBusy,
    isUnresolved: outcome.isUnresolved,
  });
  useInvalidFieldFocus({ attempt: submitCount, containerRef: formRef, isBusy });

  async function offerExisting(name: string, code: string): Promise<void> {
    const session = captureSession();
    const existing = await findLoanContactByName(name).catch(() => null);
    if (!isCurrentSession(session) || toLoanContactPayload(getValues()).name !== name) return;
    if (existing === null) {
      setError("name", { message: t(`errors.${conflictCodeKey(code)}`), type: "server" });
      return;
    }
    setConflict({
      contact: existing,
      kind: existing.archivedAt === null ? "duplicate" : "archived",
    });
  }

  function explainRejection(name: string, error: unknown) {
    if (error instanceof ApiError && isNameConflict(error.code)) {
      void offerExisting(name, error.code ?? "");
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
    if (!isFullyHandled) setFormError(tForm("fallback"));
  }

  function restore(contact: LoanContactView) {
    let verifiedContact: Nullable<LoanContactView> = null;
    void outcome.submit({
      onRejected: () => toast.error(t("errors.restoreFailed")),
      onSaved: ({ isMounted, result }) => {
        if (!isMounted) toast.success(tPage("restored"));
        else onResolved({ contact: result ?? contact, kind: "restored" });
      },
      refreshVerified: () => {
        if (verifiedContact !== null) syncRestoredContact(verifiedContact);
      },
      verify: async () => {
        verifiedContact = await findLoanContactByName(contact.name);
        return verifiedContact?.archivedAt === null;
      },
      write: () => restoreContact.mutateAsync(contact.id),
    });
  }

  function create(values: LoanContactFormValues) {
    if (outcome.isUnresolved) return;
    setFormError(null);
    setConflict(null);
    const payload = toLoanContactPayload(values);
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) explainRejection(payload.name, error);
        else toast.error(t("errors.generic"));
      },
      onSaved: ({ isMounted, result }) => {
        if (!isMounted) toast.success(tPage("success"));
        else if (result !== undefined) onResolved({ contact: result, kind: "created" });
      },
      readInput: () => getValues(),
      refreshVerified: null,
      verify: null,
      write: () => createContact.mutateAsync(payload),
    });
  }

  return (
    <FormDialogForm
      isBusy={isBusy}
      onSubmit={(event) => void handleSubmit(create)(event)}
      ref={formRef}
    >
      <FormDialogBody>
        <LoanContactFields
          errors={errors}
          onNameChange={() => setConflict(null)}
          register={register}
        />

        {conflict === null ? null : (
          <ConflictPanel
            action={conflictAction}
            conflict={conflict}
            isRestoreBlocked={outcome.isUnresolved}
            isRestoring={restoreContact.isPending}
            onRestore={() => restore(conflict.contact)}
            onUse={() => onResolved({ contact: conflict.contact, kind: "existing" })}
          />
        )}
        {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
        <UnknownOutcomeNotice state={outcome.notice} />
      </FormDialogBody>
      <FormDialogFooter
        isBusy={isBusy}
        isSubmitDisabled={outcome.isUnresolved}
        onCancel={onCancel}
        submitLabel={t("submit")}
      />
    </FormDialogForm>
  );
}

function conflictCodeKey(code: string): "archivedName" | "duplicateName" {
  return code === LOAN_CONTACT_ERROR_CODES.archivedName ? "archivedName" : "duplicateName";
}

function ConflictPanel({
  action,
  conflict,
  isRestoreBlocked,
  isRestoring,
  onRestore,
  onUse,
}: {
  action: LoanContactConflictAction;
  conflict: LoanContactConflict;
  isRestoreBlocked: boolean;
  isRestoring: boolean;
  onRestore: () => void;
  onUse: () => void;
}) {
  const t = useTranslations("loans.contactCreate.conflict");
  const name = conflict.contact.name;

  return (
    <div
      className="flex flex-col items-start gap-2 rounded-lg border border-warning/30 bg-warning-soft px-3 py-2.5"
      role="alert"
    >
      <p className="text-sm text-foreground">
        {conflict.kind === "archived" ? t("archived", { name }) : t("duplicate", { name })}
      </p>
      {conflict.kind === "archived" ? (
        <Button
          className="h-auto min-h-11 whitespace-normal sm:min-h-8"
          disabled={isRestoring || isRestoreBlocked}
          loading={isRestoring}
          onClick={onRestore}
          type="button"
          variant="secondary"
        >
          <UiIcon name="refresh" size={16} />
          {t("restore", { name })}
        </Button>
      ) : (
        <Button
          className="h-auto min-h-11 whitespace-normal sm:min-h-8"
          onClick={onUse}
          type="button"
          variant="secondary"
        >
          <UiIcon name={action === "select" ? "check" : "arrow-right"} size={16} />
          {action === "select" ? t("select", { name }) : t("open")}
        </Button>
      )}
    </div>
  );
}

function isNameConflict(code: string | undefined): boolean {
  return (
    code === LOAN_CONTACT_ERROR_CODES.archivedName ||
    code === LOAN_CONTACT_ERROR_CODES.duplicateName
  );
}
