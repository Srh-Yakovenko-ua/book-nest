"use client";

import { useTranslations } from "next-intl";

import type { SingleSelectPickerLabels } from "@/components/single-select-picker";

export function useBookPickerLabels(): SingleSelectPickerLabels {
  const t = useTranslations("books.singlePicker");

  return {
    change: t("change"),
    collapse: t("collapse"),
    empty: t("empty"),
    loadError: t("loadError"),
    loading: t("loading"),
    loadMoreError: t("loadMoreError"),
    noMatch: t("noMatch"),
    results: t("results"),
    resultsCount: (count) => t("resultsCount", { count }),
    retry: t("retry"),
    search: t("search"),
  };
}
