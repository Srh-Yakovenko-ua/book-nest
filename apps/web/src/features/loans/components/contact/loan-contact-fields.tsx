"use client";

import type { FieldErrors, UseFormRegister } from "react-hook-form";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { FormFieldLabel } from "@/components/form-field-label";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";

import type { LoanContactFormValues } from "../../model/loan-contact-form";

type LoanContactFieldsProps = {
  errors: FieldErrors<LoanContactFormValues>;
  onNameChange?: () => void;
  register: UseFormRegister<LoanContactFormValues>;
};

export function LoanContactFields({ errors, onNameChange, register }: LoanContactFieldsProps) {
  const t = useTranslations("loans.contactCreate");
  const id = useId();
  const ids = {
    contact: `${id}-contact`,
    contactError: `${id}-contact-error`,
    name: `${id}-name`,
    nameError: `${id}-name-error`,
  };

  return (
    <>
      <div className="flex flex-col gap-2">
        <FormFieldLabel htmlFor={ids.name} requirement="required">
          {t("name")}
        </FormFieldLabel>
        <Input
          aria-describedby={errors.name ? ids.nameError : undefined}
          aria-invalid={errors.name !== undefined}
          aria-required
          autoComplete="off"
          className="h-10"
          id={ids.name}
          placeholder={t("namePlaceholder")}
          {...register("name", { onChange: onNameChange })}
        />
        <FieldError error={errors.name} id={ids.nameError} />
      </div>

      <div className="flex flex-col gap-2">
        <FormFieldLabel htmlFor={ids.contact} requirement="optional">
          {t("contact")}
        </FormFieldLabel>
        <Input
          aria-describedby={errors.contact ? ids.contactError : undefined}
          aria-invalid={errors.contact !== undefined}
          autoComplete="off"
          className="h-10"
          id={ids.contact}
          placeholder={t("contactPlaceholder")}
          {...register("contact")}
        />
        <FieldError error={errors.contact} id={ids.contactError} />
      </div>
    </>
  );
}
