"use client";

import type { LoanDirection, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { useWatch } from "react-hook-form";

import { FormFieldLabel } from "@/components/form-field-label";
import { FieldError } from "@/components/ui/field-error";

import type { LoanContactSelection } from "../model/loan-contact-selection";
import type { LoanFormApi } from "../model/use-loan-form";

import { restoreFocusTo } from "../model/loan-focus";
import { CreateLoanContactDialog } from "./contact/create-loan-contact-dialog";
import { LoanContactPicker } from "./loan-contact-picker";

type LoanContactFieldProps = {
  direction: LoanDirection;
  form: LoanFormApi;
  newContactName: Nullable<string>;
  onNewContactNameChange: (name: Nullable<string>) => void;
};

export function LoanContactField({
  direction,
  form,
  newContactName,
  onNewContactNameChange,
}: LoanContactFieldProps) {
  const t = useTranslations("books.details.loan");
  const id = useId();
  const errorId = `${id}-error`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [isFocusReturning, setFocusReturning] = useState(false);
  const {
    control,
    formState: { errors },
    setValue,
  } = form;
  const contactId = useWatch({ control, name: "loanContactId" });
  const contactName = useWatch({ control, name: "loanContactName" });
  const error = errors.loanContactId;

  function select(selection: Nullable<LoanContactSelection>) {
    setValue("loanContactName", selection?.name ?? "");
    setValue("loanContactId", selection?.kind === "picked" ? selection.contactId : "", {
      shouldValidate: true,
    });
  }

  function closeNewContact() {
    setFocusReturning(true);
    onNewContactNameChange(null);
  }

  return (
    <>
      <div className="flex flex-col gap-2" onBlur={() => setFocusReturning(false)}>
        <FormFieldLabel htmlFor={id} requirement="required">
          {t(`${direction}.personName`)}
        </FormFieldLabel>
        <LoanContactPicker
          describedBy={error ? errorId : undefined}
          direction={direction}
          id={id}
          inputRef={inputRef}
          invalid={error !== undefined}
          label={t(`${direction}.personName`)}
          onChange={select}
          onRequestCreate={onNewContactNameChange}
          opensOnFocus={newContactName === null && !isFocusReturning && error === undefined}
          placeholder={t(`${direction}.personNamePlaceholder`)}
          value={contactId === "" ? null : { contactId, kind: "picked", name: contactName }}
        />
        <FieldError error={error} id={errorId} />
      </div>
      <CreateLoanContactDialog
        conflictAction="select"
        initialName={newContactName ?? ""}
        onCloseAutoFocus={(event) => restoreFocusTo(event, inputRef.current)}
        onOpenChange={(open) => {
          if (!open) closeNewContact();
        }}
        onResolved={({ contact }) => {
          select({ contactId: contact.id, kind: "picked", name: contact.name });
          closeNewContact();
        }}
        open={newContactName !== null}
      />
    </>
  );
}
