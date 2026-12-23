"use client";

import type { Control, FieldErrors, UseFormRegister } from "react-hook-form";

import { SERIES_DESCRIPTION_MAX } from "@app/shared";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { Controller, useWatch } from "react-hook-form";

import { FormFieldLabel } from "@/components/form-field-label";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  blockNegativeNumberKeys,
  blockNegativeNumberPaste,
} from "@/lib/block-negative-number-keys";

import type { SeriesFormInput, SeriesFormValues } from "../model/series-form";

import { BOOK_GENRES_MAX } from "../model/book-classification-fields";
import { SERIES_FORM_LIMITS } from "../model/series-form";
import { AuthorsField, useAuthorsFieldFocus } from "./authors-field";
import { GenresField } from "./genres-field";
import { SeriesStatusChips } from "./series-status-chips";

type SeriesFormFieldsProps = {
  areAuthorsDerived: boolean;
  control: Control<SeriesFormInput, unknown, SeriesFormValues>;
  errors: FieldErrors<SeriesFormInput>;
  register: UseFormRegister<SeriesFormInput>;
};

export function SeriesFormFields({
  areAuthorsDerived,
  control,
  errors,
  register,
}: SeriesFormFieldsProps) {
  const t = useTranslations("series.dialog");
  const authorsFocus = useAuthorsFieldFocus();
  const id = useId();
  const description = useWatch({ control, name: "description" });
  const ids = {
    authorsError: `${id}-authors-error`,
    counter: `${id}-description-counter`,
    description: `${id}-description`,
    descriptionError: `${id}-description-error`,
    genres: `${id}-genres`,
    genresError: `${id}-genres-error`,
    name: `${id}-name`,
    nameError: `${id}-name-error`,
    totalBooks: `${id}-total-books`,
    totalBooksError: `${id}-total-books-error`,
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
          maxLength={SERIES_FORM_LIMITS.nameMax}
          placeholder={t("namePlaceholder")}
          {...register("name")}
        />
        <FieldError error={errors.name} id={ids.nameError} />
      </div>

      {areAuthorsDerived ? (
        <DerivedAuthors control={control} />
      ) : (
        <div className="flex flex-col gap-2">
          <FormFieldLabel {...authorsFocus.labelProps} requirement="optional">
            {t("authors")}
          </FormFieldLabel>
          <Controller
            control={control}
            name="authors"
            render={({ field, fieldState }) => (
              <>
                <AuthorsField
                  describedBy={fieldState.error ? ids.authorsError : undefined}
                  invalid={fieldState.invalid}
                  onChange={field.onChange}
                  value={field.value}
                  {...authorsFocus.fieldProps}
                />
                <FieldError error={fieldState.error} id={ids.authorsError} />
              </>
            )}
          />
        </div>
      )}

      <div className="flex flex-col gap-2">
        <Label>{t("status")}</Label>
        <Controller
          control={control}
          name="status"
          render={({ field }) => (
            <SeriesStatusChips label={t("status")} onChange={field.onChange} value={field.value} />
          )}
        />
      </div>

      <div className="flex flex-col gap-2">
        <FormFieldLabel htmlFor={ids.genres} requirement="optional">
          {t("genres")}
        </FormFieldLabel>
        <Controller
          control={control}
          name="genres"
          render={({ field, fieldState }) => (
            <>
              <GenresField id={ids.genres} onChange={field.onChange} value={field.value} />
              <FieldError error={fieldState.error} id={ids.genresError} />
            </>
          )}
        />
        <p className="text-xs text-muted-foreground">{t("genresHint", { max: BOOK_GENRES_MAX })}</p>
      </div>

      <div className="flex flex-col gap-2">
        <FormFieldLabel htmlFor={ids.totalBooks} requirement="optional">
          {t("totalBooks")}
        </FormFieldLabel>
        <Input
          aria-describedby={errors.totalBooks ? ids.totalBooksError : undefined}
          aria-invalid={errors.totalBooks !== undefined}
          autoComplete="off"
          className="h-10 sm:w-40"
          id={ids.totalBooks}
          inputMode="numeric"
          max={SERIES_FORM_LIMITS.totalBooksMax}
          min={SERIES_FORM_LIMITS.totalBooksMin}
          onKeyDown={blockNegativeNumberKeys}
          onPaste={blockNegativeNumberPaste}
          placeholder={t("totalBooksPlaceholder")}
          step={1}
          type="number"
          {...register("totalBooks", {
            setValueAs: (value: number | string | undefined) =>
              value === "" || value === undefined ? undefined : Number(value),
          })}
        />
        <FieldError error={errors.totalBooks} id={ids.totalBooksError} />
      </div>

      <div className="flex flex-col gap-2">
        <FormFieldLabel htmlFor={ids.description} requirement="optional">
          {t("descriptionLabel")}
        </FormFieldLabel>
        <Textarea
          aria-describedby={
            errors.description ? `${ids.descriptionError} ${ids.counter}` : ids.counter
          }
          aria-invalid={errors.description !== undefined}
          id={ids.description}
          maxLength={SERIES_DESCRIPTION_MAX}
          placeholder={t("descriptionPlaceholder")}
          {...register("description")}
        />
        <div className="flex items-start justify-between gap-2">
          <FieldError error={errors.description} id={ids.descriptionError} />
          <span className="ml-auto text-xs text-muted-foreground tabular-nums" id={ids.counter}>
            {description.length}/{SERIES_DESCRIPTION_MAX}
          </span>
        </div>
      </div>
    </>
  );
}

function DerivedAuthors({ control }: Pick<SeriesFormFieldsProps, "control">) {
  const t = useTranslations("series");
  const authors = useWatch({ control, name: "authors" });

  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-sm font-medium text-ink">{t("dialog.authors")}</p>
      <p className="text-xs text-muted-foreground">{t("editDialog.authorsDerivedHint")}</p>
      {authors.length === 0 ? null : (
        <p className="text-sm text-foreground">{authors.map(({ name }) => name).join(", ")}</p>
      )}
    </div>
  );
}
