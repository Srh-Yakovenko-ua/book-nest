"use client";

import { useTranslations } from "next-intl";

import type { EmptyStateAction } from "@/lib/empty-states";

import { assertNever } from "@/lib/assert-never";

export type NoResultsReset = {
  kind: "all" | "search";
  onReset: () => void;
};

export function useNoResultsResetAction(kind: NoResultsReset["kind"]): EmptyStateAction {
  const tSearch = useTranslations("common.collection.search");
  const tFilters = useTranslations("common.filters");

  switch (kind) {
    case "all":
      return { icon: "refresh", label: tFilters("clearAll") };
    case "search":
      return { icon: "x", label: tSearch("clear") };
    default:
      return assertNever(kind);
  }
}
