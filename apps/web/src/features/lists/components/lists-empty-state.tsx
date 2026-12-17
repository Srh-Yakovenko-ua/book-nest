"use client";

import type { Nullable } from "@app/shared";
import type { Ref } from "react";

import { useTranslations } from "next-intl";

import type { EmptyReason } from "@/lib/content-state";

import { EmptyState } from "@/components/empty-state";
import { assertNever } from "@/lib/assert-never";

type ListsEmptyStateProps = {
  createButtonRef?: Ref<HTMLButtonElement>;
  onClearAll: () => void;
  onClearSearch: () => void;
  onCreateList: () => void;
  onOpenLibrary: Nullable<() => void>;
  reason: EmptyReason;
};

export function ListsEmptyState({
  createButtonRef,
  onClearAll,
  onClearSearch,
  onCreateList,
  onOpenLibrary,
  reason,
}: ListsEmptyStateProps) {
  const t = useTranslations("lists.catalog");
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
          onPrimary={onCreateList}
          onSecondary={onOpenLibrary ?? undefined}
          primaryRef={createButtonRef}
          state={{
            desc: t("empty.description"),
            illu: "empty-lists",
            primary: { icon: "plus", label: t("empty.create") },
            secondary:
              onOpenLibrary === null ? undefined : { icon: "book", label: t("empty.secondary") },
            title: t("empty.title"),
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
