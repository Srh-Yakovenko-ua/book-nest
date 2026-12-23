"use client";

import type { BookView, LoanDirection, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import type { LoanFormApi, LoanFormValues } from "@/features/loans";
import type { useSubmissionOutcome } from "@/hooks/use-submission-outcome";

import { BookThumb } from "@/components/book-thumb";
import { FormBanner } from "@/components/form-banner";
import { FormDialogBody, FormDialogFooter, FormDialogForm } from "@/components/form-dialog-frame";
import { UiIcon } from "@/components/icons";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { LoanContactField, LoanTermsFields } from "@/features/loans";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";

import { isRepeatUnsafe } from "../model/submission-repeat";

export type LoanRejection = { books: BookView[]; message: string };

type LoanTermsStepProps = {
  books: Nullable<BookView[]>;
  direction: LoanDirection;
  fixedContactName: Nullable<string>;
  form: LoanFormApi;
  isSavedBeforeLaterInput: boolean;
  onCancel: () => void;
  onSubmit: (values: LoanFormValues) => void;
  openingDay: string;
  outcome: Pick<ReturnType<typeof useSubmissionOutcome>, "isBusy" | "isUnresolved" | "notice">;
  rejection: Nullable<LoanRejection>;
  today: string;
};

export function LoanTermsStep({
  books,
  direction,
  fixedContactName,
  form,
  isSavedBeforeLaterInput,
  onCancel,
  onSubmit,
  openingDay,
  outcome,
  rejection,
  today,
}: LoanTermsStepProps) {
  const t = useTranslations("books.details.loan");
  const tForm = useTranslations("common.form");
  const formRef = useRef<HTMLFormElement>(null);
  const [newContactName, setNewContactName] = useState<Nullable<string>>(null);
  const {
    formState: { submitCount },
    getValues,
    handleSubmit,
    resetField,
  } = form;
  const isRepeatBlocked = books === null ? isRepeatUnsafe(outcome.notice) : outcome.isUnresolved;
  const isSubmitDisabled = isRepeatBlocked || isSavedBeforeLaterInput || newContactName !== null;

  useInvalidFieldFocus({ attempt: submitCount, containerRef: formRef, isBusy: outcome.isBusy });

  useEffect(() => {
    if (openingDay === today || getValues("loanDate") !== openingDay) return;
    resetField("loanDate", { defaultValue: today });
  }, [getValues, openingDay, resetField, today]);

  return (
    <FormDialogForm
      isBusy={outcome.isBusy}
      onSubmit={(event) => {
        if (!isSubmitDisabled) void handleSubmit(onSubmit)(event);
      }}
      ref={formRef}
    >
      <FormDialogBody>
        {books === null ? null : (
          <SelectedLoanBooks
            books={books}
            contactName={fixedContactName}
            personLabel={t(`${direction}.personName`)}
          />
        )}
        {fixedContactName === null ? (
          <LoanContactField
            direction={direction}
            form={form}
            newContactName={newContactName}
            onNewContactNameChange={setNewContactName}
          />
        ) : null}
        <LoanTermsFields direction={direction} form={form} isLoanDateRequired today={today} />
        {rejection === null ? null : (
          <FormBanner variant="error">
            <p>{rejection.message}</p>
            {rejection.books.length === 0 ? null : (
              <ul className="list-inside list-disc">
                {rejection.books.map(({ id, title }) => (
                  <li className="break-words" key={id}>
                    {title}
                  </li>
                ))}
              </ul>
            )}
          </FormBanner>
        )}
        {isSavedBeforeLaterInput ? (
          <FormBanner variant="success">{tForm("laterInput")}</FormBanner>
        ) : null}
        <UnknownOutcomeNotice state={outcome.notice} />
      </FormDialogBody>
      <FormDialogFooter
        isBusy={outcome.isBusy}
        isSubmitDisabled={isSubmitDisabled}
        onCancel={onCancel}
        submitLabel={t("submit")}
      />
    </FormDialogForm>
  );
}

function SelectedLoanBooks({
  books,
  contactName,
  personLabel,
}: {
  books: BookView[];
  contactName: Nullable<string>;
  personLabel: string;
}) {
  const t = useTranslations("books.details.loan.batch");

  return (
    <div className="flex flex-col gap-3 rounded-md border border-border bg-secondary/40 p-3.5">
      {contactName === null ? null : (
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground">{personLabel}</span>
          <span className="flex min-w-0 items-center gap-2 text-sm font-medium text-foreground">
            <UiIcon aria-hidden className="shrink-0 text-muted-foreground" name="user" size={16} />
            <span className="truncate">{contactName}</span>
          </span>
        </div>
      )}
      <p className="text-xs text-muted-foreground">{t("appliesTo", { count: books.length })}</p>
      <ul className="flex flex-wrap gap-2">
        {books.map((entry) => (
          <li
            className="flex max-w-full min-w-0 items-center gap-2 rounded-md border border-border bg-background px-2 py-1.5"
            key={entry.id}
          >
            <BookThumb book={entry} />
            <span className="truncate text-xs font-medium text-ink">{entry.title}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
