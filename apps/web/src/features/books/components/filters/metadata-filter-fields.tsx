"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useId } from "react";

import type {
  BooksControllerListAgeCategoryItem,
  BooksControllerListBookType,
  BooksControllerListLanguageItem,
} from "@/shared/api/generated/model";

import { PresenceFilterField } from "@/components/filters/fields/presence-filter-field";
import { FilterSection } from "@/components/filters/filter-section";
import { Multiselect } from "@/components/ui/multiselect";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type BookTypeFilterFieldProps<TBookType extends BooksControllerListBookType> = {
  label: string;
  onChange: (next: Nullable<TBookType>) => void;
  options: readonly TBookType[];
  value: Nullable<TBookType>;
};

type CoverFilterFieldProps = {
  label: string;
  onChange: (next: Nullable<boolean>) => void;
  value: Nullable<boolean>;
};

type MultiValueFilterFieldProps<TValue extends string> = {
  label: string;
  onChange: (next: TValue[]) => void;
  options: readonly TValue[];
  value: TValue[];
};

const ANY_BOOK_TYPE = "all";

export function AgeCategoryFilterField<TAge extends BooksControllerListAgeCategoryItem>({
  label,
  onChange,
  options,
  value,
}: MultiValueFilterFieldProps<TAge>) {
  const t = useTranslations("books.library.filters");
  const tAge = useTranslations("books.classification.ageCategoryLabels");
  const titleId = useId();

  return (
    <FilterSection title={label} titleId={titleId}>
      <Multiselect
        aria-labelledby={titleId}
        emptyText={t("ageCategoryEmpty")}
        onValueChange={(next) => onChange(options.filter((option) => next.includes(option)))}
        options={options.map((option: BooksControllerListAgeCategoryItem) => ({
          label: tAge(option),
          value: option,
        }))}
        placeholder={t("ageCategoryPlaceholder")}
        searchPlaceholder={t("ageCategorySearch")}
        value={value}
      />
    </FilterSection>
  );
}

export function BookTypeFilterField<TBookType extends BooksControllerListBookType>({
  label,
  onChange,
  options,
  value,
}: BookTypeFilterFieldProps<TBookType>) {
  const t = useTranslations("books.library.filters.bookType");
  const titleId = useId();
  const triggerId = useId();

  return (
    <FilterSection title={label} titleId={titleId}>
      <Select
        onValueChange={(next) => onChange(options.find((option) => option === next) ?? null)}
        value={value ?? ANY_BOOK_TYPE}
      >
        <SelectTrigger
          aria-labelledby={`${titleId} ${triggerId}`}
          className="h-10 w-full data-[size=default]:h-10 max-sm:h-11 max-sm:data-[size=default]:h-11"
          id={triggerId}
          isClearable={value !== null}
          onClear={() => onChange(null)}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ANY_BOOK_TYPE}>{t("all")}</SelectItem>
          {options.map((option: BooksControllerListBookType) => (
            <SelectItem key={option} value={option}>
              {t(option)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FilterSection>
  );
}

export function CoverFilterField({ label, onChange, value }: CoverFilterFieldProps) {
  const t = useTranslations("books.library.filters.cover");

  return (
    <FilterSection title={label}>
      <PresenceFilterField
        labels={{ any: t("all"), no: t("without"), yes: t("with") }}
        onChange={onChange}
        value={value}
      />
    </FilterSection>
  );
}

export function LanguageFilterField<TLanguage extends BooksControllerListLanguageItem>({
  label,
  onChange,
  options,
  value,
}: MultiValueFilterFieldProps<TLanguage>) {
  const t = useTranslations("books.library.filters");
  const tLanguage = useTranslations("books.classification.languageLabels");
  const titleId = useId();

  return (
    <FilterSection title={label} titleId={titleId}>
      <Multiselect
        aria-labelledby={titleId}
        emptyText={t("languageEmpty")}
        onValueChange={(next) => onChange(options.filter((option) => next.includes(option)))}
        options={options.map((option: BooksControllerListLanguageItem) => ({
          label: tLanguage(option),
          value: option,
        }))}
        placeholder={t("languagePlaceholder")}
        searchPlaceholder={t("languageSearch")}
        value={value}
      />
    </FilterSection>
  );
}
