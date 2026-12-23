"use client";

import { CHARACTER_TEXT_MAX } from "@app/shared";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { Controller, useWatch } from "react-hook-form";

import { FormFieldLabel } from "@/components/form-field-label";
import { FieldError } from "@/components/ui/field-error";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

import type {
  CharacterImpressionFormControl,
  CharacterImpressionFormErrors,
  CharacterImpressionFormRegister,
} from "../model/character-impression-form";

type CharacterImpressionFormFieldsProps = {
  control: CharacterImpressionFormControl;
  errors: CharacterImpressionFormErrors;
  register: CharacterImpressionFormRegister;
};

export function CharacterImpressionFormFields({
  control,
  errors,
  register,
}: CharacterImpressionFormFieldsProps) {
  const t = useTranslations("characters.page.hub.impressions.form");
  const idPrefix = useId();
  const text = useWatch({ control, name: "personalImpression" });
  const ids = {
    counter: `${idPrefix}-counter`,
    error: `${idPrefix}-error`,
    spoiler: `${idPrefix}-spoiler`,
    spoilerHint: `${idPrefix}-spoiler-hint`,
    text: `${idPrefix}-text`,
  };
  const textError = errors.personalImpression;

  return (
    <>
      <div className="flex flex-col gap-2">
        <FormFieldLabel htmlFor={ids.text} requirement="required">
          {t("label")}
        </FormFieldLabel>
        <Textarea
          aria-describedby={textError === undefined ? ids.counter : `${ids.error} ${ids.counter}`}
          aria-invalid={textError !== undefined}
          aria-required
          className="min-h-40"
          id={ids.text}
          placeholder={t("placeholder")}
          {...register("personalImpression")}
        />
        <div className="flex items-start justify-between gap-2">
          <FieldError error={textError} id={ids.error} />
          <span
            className="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums data-over:text-destructive"
            data-over={text.length > CHARACTER_TEXT_MAX.longText || undefined}
            id={ids.counter}
          >
            {text.length}/{CHARACTER_TEXT_MAX.longText}
          </span>
        </div>
      </div>

      <Controller
        control={control}
        name="personalImpressionIsSpoiler"
        render={({ field }) => (
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-0.5">
              <Label className="cursor-pointer" htmlFor={ids.spoiler}>
                {t("spoiler")}
              </Label>
              <p className="text-xs text-muted-foreground" id={ids.spoilerHint}>
                {t("spoilerHint")}
              </p>
            </div>
            <Switch
              aria-describedby={ids.spoilerHint}
              checked={field.value}
              id={ids.spoiler}
              onBlur={field.onBlur}
              onCheckedChange={field.onChange}
              ref={field.ref}
            />
          </div>
        )}
      />
    </>
  );
}
