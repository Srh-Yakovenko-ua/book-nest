"use client";

import { useTranslations } from "next-intl";

import type { RangeValue } from "@/lib/filters/range-validation";

import { DateRangeField } from "@/components/filters/fields/calendar-range-fields";
import { FilterSection } from "@/components/filters/filter-section";
import { FilterSheet } from "@/components/filters/filter-sheet";
import { useFilterDraft } from "@/hooks/use-filter-draft";
import { withCurrencySelection } from "@/lib/filters/currency-price";
import { facetOptionsStatus } from "@/lib/filters/facet-options";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";

import type {
  DeliveryHistoryAdvancedState,
  DeliveryHistoryFilterValues,
  DeliveryHistoryTab,
} from "../model/history-params";

import { useHistoryFacets } from "../api/use-history-facets";
import {
  DELIVERY_HISTORY_CURRENCY_VALUES,
  DELIVERY_HISTORY_FILTER_DEFAULTS,
  hasInvalidHistoryRange,
  historyFilterValuesOf,
} from "../model/history-params";
import { ServiceFilterField, StoreFilterField } from "./filters/entity-filter-fields";
import { CurrencyFilterField, OrderTotalFilterField } from "./filters/money-filter-fields";
import { BookCountFilterField, OrderDateFilterField } from "./filters/range-filter-fields";

type DeliveryHistoryAdvancedFiltersProps = {
  activeCount: number;
  onApply: (draft: DeliveryHistoryAdvancedState) => void;
  state: DeliveryHistoryAdvancedState;
  tab: DeliveryHistoryTab;
};

type TerminalDateFilterFieldProps = {
  onChange: (next: RangeValue<string>) => void;
  tab: DeliveryHistoryTab;
  value: RangeValue<string>;
};

const TERMINAL_DATE_TEXT = {
  cancelled: "cancelledDate",
  received: "receivedDate",
} as const satisfies Record<DeliveryHistoryTab, string>;

export function DeliveryHistoryAdvancedFilters({
  activeCount,
  onApply,
  state,
  tab,
}: DeliveryHistoryAdvancedFiltersProps) {
  const t = useTranslations("delivery.history.advancedFilters");
  const filterDraft = useFilterDraft({
    committed: historyFilterValuesOf({ state, tab }),
    defaults: DELIVERY_HISTORY_FILTER_DEFAULTS,
    isEqual: areFilterValuesEqual,
    onApply: (values) => onApply({ ...state, ...values }),
    scopeKey: tab,
    validate: (values) => !hasInvalidHistoryRange(values),
  });
  const { draft, patchDraft } = filterDraft;
  const facets = useHistoryFacets({ enabled: filterDraft.open, tab });
  const facetStatus = facetOptionsStatus(facets);
  const retryFacets = () => void facets.refetch();
  const isCancelledTab = tab === "cancelled";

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
      <StoreFilterField
        entries={facets.data?.stores}
        onChange={(store) => patchDraft({ store })}
        onRetry={retryFacets}
        status={facetStatus}
        value={draft.store}
      />
      <ServiceFilterField
        description={t("service.hint")}
        entries={facets.data?.services}
        onChange={(service) => patchDraft({ service })}
        onRetry={retryFacets}
        status={facetStatus}
        value={draft.service}
      />
      <OrderDateFilterField
        onChange={({ from, to }) => patchDraft({ from, to })}
        value={{ from: draft.from, to: draft.to }}
      />
      <TerminalDateFilterField
        onChange={({ from, to }) =>
          patchDraft(
            isCancelledTab
              ? { cancelledFrom: from, cancelledTo: to }
              : { receivedFrom: from, receivedTo: to },
          )
        }
        tab={tab}
        value={terminalRangeOf({ draft, tab })}
      />
      <BookCountFilterField
        description={isCancelledTab ? t("booksCount.cancelledHint") : t("booksCount.receivedHint")}
        onChange={({ from, to }) => patchDraft({ booksMax: to, booksMin: from })}
        value={{ from: draft.booksMin, to: draft.booksMax }}
      />
      <CurrencyFilterField
        onChange={(currency) => patchDraft(withCurrencySelection(draft, currency))}
        options={DELIVERY_HISTORY_CURRENCY_VALUES}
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

function TerminalDateFilterField({ onChange, tab, value }: TerminalDateFilterFieldProps) {
  const t = useTranslations("delivery.history.advancedFilters");
  const text = TERMINAL_DATE_TEXT[tab];
  const label = t(`sections.${text}`);

  return (
    <FilterSection description={t(`${text}.hint`)} title={label}>
      <DateRangeField
        maxLabel={t(`${text}.to`)}
        minLabel={t(`${text}.from`)}
        onChange={onChange}
        value={value}
      />
    </FilterSection>
  );
}

function terminalRangeOf({
  draft,
  tab,
}: {
  draft: DeliveryHistoryFilterValues;
  tab: DeliveryHistoryTab;
}): RangeValue<string> {
  if (tab === "cancelled") return { from: draft.cancelledFrom, to: draft.cancelledTo };
  return { from: draft.receivedFrom, to: draft.receivedTo };
}
