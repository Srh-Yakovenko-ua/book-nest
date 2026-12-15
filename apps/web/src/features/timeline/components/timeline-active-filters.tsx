"use client";

import type { TimelineImportance } from "@app/shared";

import { TIMELINE_EVENT_TYPES } from "@app/shared";
import { useTranslations } from "next-intl";

import type { ActiveFilterChip } from "@/components/catalog/active-filters";

import { ActiveFilters } from "@/components/catalog/active-filters";

import type { TimelineEventsFilterState } from "../model/timeline-events-query";

import { IMPORTANCE_META } from "../model/importance-meta";

const IMPORTANCE_CHIP_ORDER = [
  "key",
  "high",
  "medium",
  "low",
] as const satisfies readonly TimelineImportance[];

type TimelineActiveFiltersProps = {
  filters: TimelineEventsFilterState;
  onChange: (filters: TimelineEventsFilterState) => void;
  onClearAll: () => void;
};

export function TimelineActiveFilters({
  filters,
  onChange,
  onClearAll,
}: TimelineActiveFiltersProps) {
  const tFilters = useTranslations("timeline.filters");
  const tTimeline = useTranslations("timeline");
  const tType = useTranslations("timeline.eventType");

  const chips: ActiveFilterChip[] = [
    ...TIMELINE_EVENT_TYPES.filter((type) => filters.eventType.includes(type)).map((type) => ({
      key: `type:${type}`,
      label: tType(type),
      onRemove: () =>
        onChange({ ...filters, eventType: filters.eventType.filter((item) => item !== type) }),
    })),
    ...IMPORTANCE_CHIP_ORDER.filter((level) => filters.importance.includes(level)).map((level) => ({
      key: `importance:${level}`,
      label: tTimeline(IMPORTANCE_META[level].labelKey),
      onRemove: () =>
        onChange({ ...filters, importance: filters.importance.filter((item) => item !== level) }),
    })),
    ...(filters.unresolved
      ? [
          {
            key: "unresolved",
            label: tFilters("openThreads"),
            onRemove: () => onChange({ ...filters, unresolved: false }),
          },
        ]
      : []),
    ...(filters.withoutChapter
      ? [
          {
            key: "withoutChapter",
            label: tFilters("withoutChapter"),
            onRemove: () => onChange({ ...filters, withoutChapter: false }),
          },
        ]
      : []),
  ];

  return <ActiveFilters chips={chips} onClearAll={onClearAll} />;
}
