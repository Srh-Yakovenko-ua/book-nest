"use client";

import { useTranslations } from "next-intl";

import { DateRangeField } from "@/components/filters/fields/calendar-range-fields";
import { FilterSection } from "@/components/filters/filter-section";
import { FilterSheet } from "@/components/filters/filter-sheet";
import { ChipGroup } from "@/components/ui/chip-group";
import { useFilterDraft } from "@/hooks/use-filter-draft";
import { withCurrencySelection } from "@/lib/filters/currency-price";
import { facetOptionsStatus } from "@/lib/filters/facet-options";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";

import type { DeliveryAdvancedState } from "../model/in-transit-params";

import { useInTransitFacets } from "../api/use-in-transit-facets";
import {
  DELIVERY_AGE_BUCKETS,
  DELIVERY_CURRENCY_VALUES,
  DELIVERY_FILTER_DEFAULTS,
  DELIVERY_STRUCTURE_VALUES,
  deliveryFilterValuesOf,
  hasInvalidDeliveryRange,
} from "../model/in-transit-params";
import { ServiceFilterField, StoreFilterField } from "./filters/entity-filter-fields";
import { CurrencyFilterField, OrderTotalFilterField } from "./filters/money-filter-fields";
import { BookCountFilterField, OrderDateFilterField } from "./filters/range-filter-fields";

type DeliveryAdvancedFiltersProps = {
  activeCount: number;
  onApply: (draft: DeliveryAdvancedState) => void;
  state: DeliveryAdvancedState;
};

export function DeliveryAdvancedFilters({
  activeCount,
  onApply,
  state,
}: DeliveryAdvancedFiltersProps) {
  const t = useTranslations("delivery.advancedFilters");
  const tAge = useTranslations("delivery.statistics.activeAge.buckets");
  const filterDraft = useFilterDraft({
    committed: deliveryFilterValuesOf(state),
    defaults: DELIVERY_FILTER_DEFAULTS,
    isEqual: areFilterValuesEqual,
    onApply: (values) => onApply({ ...state, ...values }),
    validate: (values) => !hasInvalidDeliveryRange(values),
  });
  const { draft, patchDraft } = filterDraft;
  const facets = useInTransitFacets(filterDraft.open);
  const facetStatus = facetOptionsStatus(facets);
  const retryFacets = () => void facets.refetch();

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
      <FilterSection title={t("sections.structure")}>
        <ChipGroup
          mode="multi"
          onValueChange={(next) =>
            patchDraft({
              structure: DELIVERY_STRUCTURE_VALUES.filter((value) => next.includes(value)),
            })
          }
          options={DELIVERY_STRUCTURE_VALUES.map((value) => ({
            label: t(`structure.${value}`),
            value,
          }))}
          size="sm"
          value={draft.structure}
        />
      </FilterSection>
      <StoreFilterField
        entries={facets.data?.stores}
        onChange={(store) => patchDraft({ store })}
        onRetry={retryFacets}
        status={facetStatus}
        value={draft.store}
      />
      <ServiceFilterField
        entries={facets.data?.services}
        onChange={(service) => patchDraft({ service })}
        onRetry={retryFacets}
        status={facetStatus}
        value={draft.service}
      />
      <OrderDateFilterField
        onChange={({ from, to }) => patchDraft({ orderedFrom: from, orderedTo: to })}
        value={{ from: draft.orderedFrom, to: draft.orderedTo }}
      />
      <FilterSection description={t("orderAgeHint")} title={t("sections.orderAge")}>
        <ChipGroup
          mode="single"
          onValueChange={(next) =>
            patchDraft({
              ageBucket: DELIVERY_AGE_BUCKETS.find((bucket) => bucket === next) ?? null,
            })
          }
          options={DELIVERY_AGE_BUCKETS.map((bucket) => ({ label: tAge(bucket), value: bucket }))}
          value={draft.ageBucket ?? ""}
        />
      </FilterSection>
      <FilterSection description={t("expectedDate.hint")} title={t("sections.expectedDate")}>
        <DateRangeField
          allowFuture
          onChange={({ from, to }) => patchDraft({ expectedFrom: from, expectedTo: to })}
          value={{ from: draft.expectedFrom, to: draft.expectedTo }}
        />
      </FilterSection>
      <BookCountFilterField
        description={t("booksCount.hint")}
        onChange={({ from, to }) => patchDraft({ booksMax: to, booksMin: from })}
        value={{ from: draft.booksMin, to: draft.booksMax }}
      />
      <CurrencyFilterField
        onChange={(currency) => patchDraft(withCurrencySelection(draft, currency))}
        options={DELIVERY_CURRENCY_VALUES}
        value={draft.currency}
      />
      <OrderTotalFilterField
        currencies={draft.currency}
        onChange={({ from, to }) => patchDraft({ priceMax: to, priceMin: from })}
        value={{ from: draft.priceMin, to: draft.priceMax }}
      />
    </FilterSheet>
  );
}
