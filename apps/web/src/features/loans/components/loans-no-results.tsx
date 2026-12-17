"use client";

import { useTranslations } from "next-intl";

import type { EmptyReason } from "@/lib/content-state";

import { EmptyState } from "@/components/empty-state";

type LoansNoResultsProps = {
  copy: { description: string; title: string };
  onClearAll: () => void;
  onClearSearch: () => void;
  reason: LoansNoResultsReason;
};

type LoansNoResultsReason = Extract<EmptyReason, "combined" | "filters" | "search">;

const NO_RESULTS_RECOVERY = {
  combined: { clears: "all", labelKey: "contentState.clearAllCriteria" },
  filters: { clears: "all", labelKey: "contentState.resetFilters" },
  search: { clears: "search", labelKey: "collection.search.clear" },
} as const satisfies Record<LoansNoResultsReason, { clears: "all" | "search"; labelKey: string }>;

export function LoansNoResults({ copy, onClearAll, onClearSearch, reason }: LoansNoResultsProps) {
  const t = useTranslations("common");
  const recovery = NO_RESULTS_RECOVERY[reason];

  return (
    <EmptyState
      onPrimary={recovery.clears === "search" ? onClearSearch : onClearAll}
      state={{
        desc: copy.description,
        illu: "empty-search",
        primary: { icon: "x", label: t(recovery.labelKey) },
        title: copy.title,
      }}
    />
  );
}
