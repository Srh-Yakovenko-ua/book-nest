"use client";

import { TIMELINE_EVENT_TYPES, TIMELINE_IMPORTANCE_LEVELS } from "@app/shared";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";

import { FilterSection } from "@/components/filters/filter-section";
import { FilterSheet } from "@/components/filters/filter-sheet";
import { ChipGroup } from "@/components/ui/chip-group";
import { Label } from "@/components/ui/label";
import { Multiselect } from "@/components/ui/multiselect";
import { Switch } from "@/components/ui/switch";

import type { TimelineEventsFilterState } from "../model/timeline-events-query";

import { IMPORTANCE_META } from "../model/importance-meta";
import {
  countTimelinePanelFilters,
  resetTimelinePanelFilters,
} from "../model/timeline-panel-filters";

type TimelineFiltersProps = {
  filters: TimelineEventsFilterState;
  onChange: (filters: TimelineEventsFilterState) => void;
};

export function TimelineFilters({ filters, onChange }: TimelineFiltersProps) {
  const t = useTranslations("timeline.filters");
  const tTimeline = useTranslations("timeline");
  const tType = useTranslations("timeline.eventType");
  const typeTitleId = useId();
  const [open, setOpen] = useState(false);
  const activeCount = countTimelinePanelFilters(filters);

  const typeOptions = TIMELINE_EVENT_TYPES.map((type) => ({ label: tType(type), value: type }));
  const importanceOptions = TIMELINE_IMPORTANCE_LEVELS.map((level) => ({
    label: tTimeline(IMPORTANCE_META[level].labelKey),
    value: level,
  }));

  function setEventType(next: string[]) {
    onChange({ ...filters, eventType: TIMELINE_EVENT_TYPES.filter((type) => next.includes(type)) });
  }

  function setImportance(next: string[]) {
    onChange({
      ...filters,
      importance: TIMELINE_IMPORTANCE_LEVELS.filter((level) => next.includes(level)),
    });
  }

  return (
    <FilterSheet
      activeCount={activeCount}
      canReset={activeCount > 0}
      description={t("description")}
      mode="live"
      onOpenChange={setOpen}
      onReset={() => onChange(resetTimelinePanelFilters(filters))}
      open={open}
    >
      <FilterSection title={t("typeLabel")} titleId={typeTitleId}>
        <Multiselect
          aria-labelledby={typeTitleId}
          emptyText={t("noOptions")}
          onValueChange={setEventType}
          options={typeOptions}
          placeholder={t("selectPlaceholder")}
          searchPlaceholder={t("searchOptions")}
          value={filters.eventType}
        />
      </FilterSection>

      <FilterSection title={t("importanceLabel")}>
        <ChipGroup
          label={t("importanceLabel")}
          mode="multi"
          onValueChange={setImportance}
          options={importanceOptions}
          size="sm"
          value={filters.importance}
        />
      </FilterSection>

      <FilterSection title={t("statusLabel")}>
        <Label className="justify-between">
          {t("unresolved")}
          <Switch
            checked={filters.unresolved}
            onCheckedChange={(checked) => onChange({ ...filters, unresolved: checked })}
          />
        </Label>
      </FilterSection>

      <FilterSection title={t("structureLabel")}>
        <Label className="justify-between">
          {t("withoutChapter")}
          <Switch
            checked={filters.withoutChapter}
            onCheckedChange={(checked) => onChange({ ...filters, withoutChapter: checked })}
          />
        </Label>
      </FilterSection>
    </FilterSheet>
  );
}
