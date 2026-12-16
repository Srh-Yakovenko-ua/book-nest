"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode, RefObject } from "react";

import { useTranslations } from "next-intl";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";
import type { CollectionResultsStatusKind } from "@/lib/collection-results";

import { type ActiveFilterChip, ActiveFilters } from "@/components/catalog/active-filters";
import { CollectionResultsStatus } from "@/components/catalog/collection-results-status";
import { CollectionToolbar } from "@/components/catalog/collection-toolbar";
import { DebouncedSearchInput } from "@/components/debounced-search-input";
import { UiIcon } from "@/components/icons";
import { assertNever } from "@/lib/assert-never";

export type ReadingQueueDragHint = "available" | "filtered" | "hidden";

export type ReadingQueueResults = {
  counts: CollectionResultCounts;
  hasCriteria: boolean;
  status: CollectionResultsStatusKind;
};

type ReadingQueueToolbarProps = {
  dragHint: ReadingQueueDragHint;
  filterChips: ActiveFilterChip[];
  filters: ReactNode;
  onClearAll: () => void;
  onClearSearch: () => void;
  onSearch: (value: string) => void;
  results: ReadingQueueResults;
  search: string;
  searchInputRef: RefObject<Nullable<HTMLInputElement>>;
  searchResetKey: number;
};

export function ReadingQueueToolbar({
  dragHint,
  filterChips,
  filters,
  onClearAll,
  onClearSearch,
  onSearch,
  results,
  search,
  searchInputRef,
  searchResetKey,
}: ReadingQueueToolbarProps) {
  const t = useTranslations("readingQueue.toolbar");
  const tResults = useTranslations("readingQueue.results");

  return (
    <div className="flex flex-col gap-3">
      <CollectionToolbar
        activeFilters={<ActiveFilters chips={filterChips} onClearAll={onClearAll} />}
        filters={filters}
        results={
          <CollectionResultsStatus
            counts={results.counts}
            hasCriteria={results.hasCriteria}
            labels={{
              found: (count) => tResults("found", { count }),
              foundPartial: ({ loaded, total }) => tResults("foundPartial", { loaded, total }),
              partial: ({ loaded, total }) => tResults("partial", { loaded, total }),
              total: (count) => tResults("total", { count }),
            }}
            status={results.status}
          />
        }
        search={
          <DebouncedSearchInput
            inputRef={searchInputRef}
            label={t("searchLabel")}
            onClear={onClearSearch}
            onSearch={onSearch}
            placeholder={t("searchPlaceholder")}
            resetKey={searchResetKey}
            size="collection"
            value={search}
          />
        }
        variant="full"
      />

      <QueueDragHint hint={dragHint} />
    </div>
  );
}

function QueueDragHint({ hint }: { hint: ReadingQueueDragHint }) {
  const t = useTranslations("readingQueue.toolbar");

  switch (hint) {
    case "available":
      return <p className="text-xs text-muted-foreground">{t("dragHint")}</p>;
    case "filtered":
      return (
        <div
          className="flex items-start gap-2 rounded-md border border-info/30 bg-info-soft/60 px-3 py-2 text-xs text-info"
          role="status"
        >
          <UiIcon aria-hidden className="mt-px shrink-0" name="info" size={14} />
          <span>{t("dragDisabledHint")}</span>
        </div>
      );
    case "hidden":
      return null;
    default:
      return assertNever(hint);
  }
}
