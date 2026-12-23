"use client";

import type { Control, FieldErrors, UseFormRegister } from "react-hook-form";

import { LIST_INPUT_LIMITS } from "@app/shared";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { useWatch } from "react-hook-form";

import { FormFieldLabel } from "@/components/form-field-label";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import type { ListFormInput, ListFormValues } from "../model/list-form";

type ListFormFieldsProps = {
  control: Control<ListFormInput, unknown, ListFormValues>;
  errors: FieldErrors<ListFormInput>;
  register: UseFormRegister<ListFormInput>;
};

export function ListFormFields({ control, errors, register }: ListFormFieldsProps) {
  const t = useTranslations("lists.manage.fields");
  const id = useId();
  const description = useWatch({ control, name: "description" });
  const ids = {
    counter: `${id}-description-counter`,
    description: `${id}-description`,
    descriptionError: `${id}-description-error`,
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
          maxLength={LIST_INPUT_LIMITS.nameMax}
          placeholder={t("namePlaceholder")}
          {...register("name")}
        />
        <FieldError error={errors.name} id={ids.nameError} />
      </div>

      <div className="flex flex-col gap-2">
        <FormFieldLabel htmlFor={ids.description} requirement="optional">
          {t("description")}
        </FormFieldLabel>
        <Textarea
          aria-describedby={
            errors.description ? `${ids.descriptionError} ${ids.counter}` : ids.counter
          }
          aria-invalid={errors.description !== undefined}
          id={ids.description}
          maxLength={LIST_INPUT_LIMITS.descriptionMax}
          placeholder={t("descriptionPlaceholder")}
          {...register("description")}
        />
        <div className="flex items-start justify-between gap-2">
          <FieldError error={errors.description} id={ids.descriptionError} />
          <span className="ml-auto text-xs text-muted-foreground tabular-nums" id={ids.counter}>
            {description.length}/{LIST_INPUT_LIMITS.descriptionMax}
          </span>
        </div>
      </div>
    </>
  );
}
