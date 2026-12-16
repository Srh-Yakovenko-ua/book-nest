"use client";

import { useTranslations } from "next-intl";

import type { EmptyStateAction } from "@/lib/empty-states";

import { assertNever } from "@/lib/assert-never";

import type { RelationshipNoResultsReset } from "./use-relationship-list-reset";

export function useRelationshipNoResultsAction(
  kind: RelationshipNoResultsReset["kind"],
): EmptyStateAction {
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
