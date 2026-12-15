"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { FilterSection } from "@/components/filters/filter-section";
import { FilterSheet } from "@/components/filters/filter-sheet";
import { ChipGroup } from "@/components/ui/chip-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useFilterDraft } from "@/hooks/use-filter-draft";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";

import type {
  DeliveryStatisticsFilterValues,
  DeliveryStatisticsQueryState,
} from "../model/statistics-params";

import {
  DELIVERY_STATISTICS_CURRENCIES,
  DELIVERY_STATISTICS_FILTER_DEFAULTS,
  DELIVERY_STATISTICS_ORDER_STATES,
  statisticsFilterValuesOf,
} from "../model/statistics-params";

type DeliveryStatisticsFiltersProps = {
  activeCount: number;
  onApply: (values: DeliveryStatisticsFilterValues) => void;
  state: DeliveryStatisticsQueryState;
  stores: readonly string[];
};

export function DeliveryStatisticsFilters({
  activeCount,
  onApply,
  state,
  stores,
}: DeliveryStatisticsFiltersProps) {
  const t = useTranslations("delivery.statistics.filters");
  const tOrderState = useTranslations("delivery.statistics.orderStatus");
  const storeTitleId = useId();
  const storeTriggerId = useId();
  const filterDraft = useFilterDraft({
    committed: statisticsFilterValuesOf(state),
    defaults: DELIVERY_STATISTICS_FILTER_DEFAULTS,
    isEqual: areFilterValuesEqual,
    onApply: (values) => onApply({ ...values, store: values.store.trim() }),
  });
  const { draft, patchDraft } = filterDraft;
  const storeOptions =
    draft.store === "" || stores.includes(draft.store) ? stores : [draft.store, ...stores];

  return (
    <FilterSheet
      activeCount={activeCount}
      canApply={filterDraft.canApply}
      canReset={filterDraft.canReset}
      description={t("description")}
      onApply={filterDraft.applyDraft}
      onOpenChange={filterDraft.changeOpen}
      onReset={filterDraft.resetDraft}
      open={filterDraft.open}
    >
      <FilterSection title={t("status")}>
        <ChipGroup
          label={t("status")}
          mode="single"
          onValueChange={(value) =>
            patchDraft({
              orderState:
                DELIVERY_STATISTICS_ORDER_STATES.find((option) => option === value) ?? null,
            })
          }
          options={DELIVERY_STATISTICS_ORDER_STATES.map((orderState) => ({
            label: tOrderState(orderState),
            value: orderState,
          }))}
          value={draft.orderState ?? ""}
        />
      </FilterSection>

      <FilterSection title={t("store")} titleId={storeTitleId}>
        <Select onValueChange={(store) => patchDraft({ store })} value={draft.store}>
          <SelectTrigger
            aria-labelledby={`${storeTitleId} ${storeTriggerId}`}
            className="h-10 w-full data-[size=default]:h-10"
            disabled={storeOptions.length === 0}
            id={storeTriggerId}
            isClearable={draft.store !== ""}
            onClear={() => patchDraft({ store: "" })}
          >
            <SelectValue placeholder={storeOptions.length === 0 ? t("storeEmpty") : t("any")} />
          </SelectTrigger>
          <SelectContent>
            {storeOptions.map((store) => (
              <SelectItem key={store} value={store}>
                {store}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterSection>

      <FilterSection title={t("currency")}>
        <ChipGroup
          label={t("currency")}
          mode="single"
          onValueChange={(value) =>
            patchDraft({
              currency: DELIVERY_STATISTICS_CURRENCIES.find((option) => option === value) ?? null,
            })
          }
          options={DELIVERY_STATISTICS_CURRENCIES.map((currency) => ({
            label: currency,
            value: currency,
          }))}
          value={draft.currency ?? ""}
        />
      </FilterSection>

      <FilterSection title={t("cancelled")}>
        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-foreground">
          <Switch
            checked={draft.includeCancelled}
            onCheckedChange={(includeCancelled) => patchDraft({ includeCancelled })}
          />
          {t("includeCancelled")}
        </label>
      </FilterSection>
    </FilterSheet>
  );
}
