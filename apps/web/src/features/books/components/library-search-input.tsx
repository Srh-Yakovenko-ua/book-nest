"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";

import { DebouncedSearchInput } from "@/components/debounced-search-input";

const SEARCH_MIN_LENGTH = 2;
const ISBN_PATTERN = /^[\d\s-]+$/;

type LibrarySearchInputProps = {
  inputRef?: RefObject<Nullable<HTMLInputElement>>;
  onClear: () => void;
  onSearch: (value: string) => void;
  resetKey?: number;
  value: string;
};

export function LibrarySearchInput({
  inputRef,
  onClear,
  onSearch,
  resetKey,
  value,
}: LibrarySearchInputProps) {
  const t = useTranslations("books.library.search");

  return (
    <DebouncedSearchInput
      inputRef={inputRef}
      isCommittable={isCommittable}
      label={t("label")}
      onClear={onClear}
      onSearch={onSearch}
      placeholder={t("placeholder")}
      resetKey={resetKey}
      size="collection"
      value={value}
    />
  );
}

function isCommittable(value: string): boolean {
  if (value.length === 0) return true;
  if (value.length >= SEARCH_MIN_LENGTH) return true;
  return ISBN_PATTERN.test(value);
}
