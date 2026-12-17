"use client";

import type { Ref } from "react";

import { useTranslations } from "next-intl";

import type { EmptyReason } from "@/lib/content-state";

import { EmptyState } from "@/components/empty-state";
import { assertNever } from "@/lib/assert-never";

type SeriesEmptyStateProps = {
  firstSeriesButtonRef: Ref<HTMLButtonElement>;
  onAddBook: () => void;
  onClearAll: () => void;
  onClearSearch: () => void;
  onCreateSeries: () => void;
  onShowAll: () => void;
  reason: EmptyReason;
};

export function SeriesEmptyState({
  firstSeriesButtonRef,
  onAddBook,
  onClearAll,
  onClearSearch,
  onCreateSeries,
  onShowAll,
  reason,
}: SeriesEmptyStateProps) {
  const t = useTranslations("series.states");
  const tContent = useTranslations("common.contentState");
  const tSearch = useTranslations("common.collection.search");

  switch (reason) {
    case "combined":
      return (
        <EmptyState
          onPrimary={onClearAll}
          state={{
            desc: t("noResults.description"),
            illu: "empty-search",
            primary: { icon: "refresh", label: tContent("clearAllCriteria") },
            title: t("noResults.title"),
          }}
        />
      );
    case "contextual":
      return (
        <EmptyState
          onPrimary={onShowAll}
          state={{
            desc: t("emptyUnfinished.description"),
            illu: "empty-queue",
            primary: { icon: "layers", label: t("emptyUnfinished.showAll") },
            title: t("emptyUnfinished.title"),
          }}
        />
      );
    case "filters":
      return (
        <EmptyState
          onPrimary={onClearAll}
          state={{
            desc: tContent("filters.description"),
            illu: "empty-search",
            primary: { icon: "refresh", label: tContent("resetFilters") },
            title: tContent("filters.title"),
          }}
        />
      );
    case "initial":
      return (
        <EmptyState
          onPrimary={onCreateSeries}
          onSecondary={onAddBook}
          primaryRef={firstSeriesButtonRef}
          state={{
            desc: t("empty.description"),
            illu: "empty-series",
            primary: { icon: "plus", label: t("empty.create") },
            secondary: { icon: "book", label: t("empty.addBook") },
            title: t("empty.title"),
          }}
        />
      );
    case "neutral":
      return (
        <EmptyState
          state={{
            desc: "",
            illu: "empty-search",
            illuSize: "sm",
            title: tContent("neutral.title"),
          }}
        />
      );
    case "search":
      return (
        <EmptyState
          onPrimary={onClearSearch}
          state={{
            desc: tContent("search.description"),
            illu: "empty-search",
            primary: { icon: "x", label: tSearch("clear") },
            title: tContent("search.title"),
          }}
        />
      );
    default:
      return assertNever(reason);
  }
}
