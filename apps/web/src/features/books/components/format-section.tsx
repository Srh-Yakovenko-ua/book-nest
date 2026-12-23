"use client";

import type { BookFormat } from "@app/shared";

import { useFormatter, useTranslations } from "next-intl";
import { type Control, Controller, useWatch } from "react-hook-form";

import { UiIcon } from "@/components/icons";
import { bookFormats } from "@/lib/book-status";

import type { CreateBookFormValues } from "../model/create-book-form";

import { FORMAT_OPTIONS } from "../model/book-status-fields";
import { FORMAT_FIELDS } from "../model/section-completeness";
import { FormSection } from "./form-section";
import { StatusChipGroup } from "./status-chip-group";
import { useSectionCompletion } from "./use-section-completion";

type FormatSectionProps = {
  control: Control<CreateBookFormValues>;
  isCollapsible?: boolean;
};

export function FormatSection({ control, isCollapsible }: FormatSectionProps) {
  const t = useTranslations("books");
  const format = useFormatter();
  const formats = (useWatch({ control, name: "formats" }) ?? []).filter(isBookFormat);
  const complete = useSectionCompletion(control, FORMAT_FIELDS);

  return (
    <FormSection
      complete={complete}
      completeLabel={t("form.sectionComplete")}
      description={t("format.description")}
      icon="layers"
      isCollapsible={isCollapsible}
      summary={
        formats.length === 0
          ? t("form.sectionEmpty")
          : format.list(formats.map((value) => t(`format.options.${value}`)))
      }
      title={t("format.title")}
    >
      <Controller
        control={control}
        name="formats"
        render={({ field }) => (
          <StatusChipGroup
            label={t("format.title")}
            mode="multi"
            onValueChange={(next) => field.onChange(next.filter(isBookFormat))}
            options={FORMAT_OPTIONS.map((value) => {
              const entry = bookFormats.find((item) => item.value === value);
              return {
                icon: entry ? <UiIcon name={entry.icon} /> : undefined,
                label: t(`format.options.${value}`),
                value,
              };
            })}
            value={field.value ?? []}
          />
        )}
      />
    </FormSection>
  );
}

function isBookFormat(value: unknown): value is BookFormat {
  return FORMAT_OPTIONS.some((option) => option === value);
}
