"use client";

import type { Nullable, ReadingStatus } from "@app/shared";
import type { Control, FieldErrors } from "react-hook-form";

import { useTranslations } from "next-intl";
import { Controller } from "react-hook-form";

import { DateField } from "@/components/date-field";
import { FormFieldLabel } from "@/components/form-field-label";
import { FieldError } from "@/components/ui/field-error";
import { Label } from "@/components/ui/label";
import { NumberStepper } from "@/components/ui/number-stepper";
import { Rating } from "@/components/ui/rating";
import { Textarea } from "@/components/ui/textarea";

import type { ReadingStatusFields, ReadingStatusFormValues } from "../model/reading-status-form";

import { READING_CURRENT_PAGE_CEILING } from "../model/reading-progress";
import { READING_FORM_LIMITS } from "../model/reading-status-form";

type ReadingStatusFieldsProps = {
  control: Control<ReadingStatusFormValues>;
  errors: FieldErrors<ReadingStatusFormValues>;
  fields: ReadingStatusFields;
  pagesCount: Nullable<number>;
  status: ReadingStatus;
  today: string;
};

export function ReadingStatusFieldsSection({
  control,
  errors,
  fields,
  pagesCount,
  status,
  today,
}: ReadingStatusFieldsProps) {
  const t = useTranslations("books.details.reading");
  const tFields = useTranslations("books.readingStatus.fields");
  const tCommon = useTranslations("common");
  const pageLabel = status === "dnf" ? t("statusDialog.stopPage") : tFields("currentPage");

  return (
    <>
      {fields.currentPage ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="status-current-page">{pageLabel}</Label>
          <Controller
            control={control}
            name="currentPage"
            render={({ field }) => (
              <NumberStepper
                ariaLabel={pageLabel}
                decrementLabel={tCommon("decrement")}
                describedBy={errors.currentPage ? "status-current-page-error" : undefined}
                id="status-current-page"
                incrementLabel={tCommon("increment")}
                invalid={errors.currentPage !== undefined}
                max={READING_CURRENT_PAGE_CEILING}
                min={0}
                onValueChange={field.onChange}
                size="sm"
                suffix={pagesCount === null ? undefined : `/ ${pagesCount}`}
                value={field.value}
              />
            )}
          />
          <FieldError error={errors.currentPage} id="status-current-page-error" />
        </div>
      ) : null}

      {fields.rating ? (
        <div className="flex flex-col gap-2">
          <Label>{tFields("rating")}</Label>
          <Controller
            control={control}
            name="rating"
            render={({ field }) => (
              <Rating
                label={tFields("rating")}
                max={READING_FORM_LIMITS.rating}
                onValueChange={(next) =>
                  field.onChange(Math.max(0, Math.min(READING_FORM_LIMITS.rating, next)))
                }
                size="lg"
                value={field.value}
                valueText={(value, max) => tCommon("ratingValueText", { max, value })}
              />
            )}
          />
        </div>
      ) : null}

      {fields.impression ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="status-impression">{tFields("impression")}</Label>
          <Controller
            control={control}
            name="impression"
            render={({ field }) => (
              <>
                <Textarea
                  aria-describedby={
                    errors.impression
                      ? "status-impression-error status-impression-counter"
                      : "status-impression-counter"
                  }
                  aria-invalid={errors.impression !== undefined}
                  id="status-impression"
                  maxLength={READING_FORM_LIMITS.impression}
                  onChange={field.onChange}
                  placeholder={tFields("impressionPlaceholder")}
                  value={field.value}
                />
                <div className="flex items-center justify-between gap-2">
                  <FieldError error={errors.impression} id="status-impression-error" />
                  <span
                    className="ml-auto text-xs text-muted-foreground tabular-nums"
                    id="status-impression-counter"
                  >
                    {field.value.length}/{READING_FORM_LIMITS.impression}
                  </span>
                </div>
              </>
            )}
          />
        </div>
      ) : null}

      {fields.date ? (
        <div className="flex flex-col gap-2">
          <FormFieldLabel htmlFor="status-date" requirement="required">
            {t("statusDialog.date")}
          </FormFieldLabel>
          <Controller
            control={control}
            name="date"
            render={({ field }) => (
              <DateField
                ariaLabel={t("statusDialog.date")}
                className="h-10 max-sm:h-11"
                describedBy={errors.date ? "status-date-error" : undefined}
                id="status-date"
                invalid={errors.date !== undefined}
                onChange={(next) => field.onChange(next ?? "")}
                required
                today={today}
                value={field.value}
              />
            )}
          />
          <FieldError error={errors.date} id="status-date-error" />
        </div>
      ) : null}

      {fields.note || fields.reason ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="status-note">
            {fields.reason ? t("statusDialog.reason") : tFields("note")}
          </Label>
          <Controller
            control={control}
            name="note"
            render={({ field }) => (
              <>
                <Textarea
                  aria-describedby={
                    errors.note ? "status-note-error status-note-counter" : "status-note-counter"
                  }
                  aria-invalid={errors.note !== undefined}
                  id="status-note"
                  maxLength={READING_FORM_LIMITS.note}
                  onChange={field.onChange}
                  placeholder={
                    fields.reason ? t("statusDialog.reasonPlaceholder") : tFields("notePlaceholder")
                  }
                  value={field.value}
                />
                <div className="flex items-center justify-between gap-2">
                  <FieldError error={errors.note} id="status-note-error" />
                  <span
                    className="ml-auto text-xs text-muted-foreground tabular-nums"
                    id="status-note-counter"
                  >
                    {field.value.length}/{READING_FORM_LIMITS.note}
                  </span>
                </div>
              </>
            )}
          />
        </div>
      ) : null}
    </>
  );
}
