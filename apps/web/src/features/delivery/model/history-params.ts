import type { Nullable } from "@app/shared";

import {
  type inferParserType,
  parseAsArrayOf,
  parseAsFloat,
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
} from "nuqs/server";

import type { FilterDimension } from "@/lib/filters/count-active-dimensions";
import type {
  DeliveryReadControllerHistoryListParams,
  DeliveryReadControllerHistoryListPriceCurrency,
} from "@/shared/api/generated/model";

import {
  isInvertedDayRange,
  isStorableDay,
  isStorableOrderId,
  storableDay,
} from "@/lib/filter-chips";
import {
  countActiveDimensions,
  filterFieldsDimension,
} from "@/lib/filters/count-active-dimensions";
import { normalizeCurrencyPrice } from "@/lib/filters/currency-price";
import { isInvertedRange, isRangeValid, parseRangeDay } from "@/lib/filters/range-validation";
import {
  DeliveryReadControllerHistoryListCurrencyItem,
  DeliveryReadControllerHistoryListOrderState,
  DeliveryReadControllerHistoryListSort,
  DeliveryReadControllerHistoryListTab,
} from "@/shared/api/generated/model";

import { isOrderTotalEditable } from "./order-total-gate";

export const DELIVERY_HISTORY_PAGE_SIZE = 10;
export const DELIVERY_HISTORY_PANEL_ID = "delivery-history-results";
export const DELIVERY_HISTORY_SORT_DEFAULT = DeliveryReadControllerHistoryListSort.newest_orders;

export const DELIVERY_HISTORY_TABS = [
  DeliveryReadControllerHistoryListTab.received,
  DeliveryReadControllerHistoryListTab.cancelled,
] as const satisfies readonly DeliveryReadControllerHistoryListTab[];

export type DeliveryHistoryTab = (typeof DELIVERY_HISTORY_TABS)[number];

export const DELIVERY_HISTORY_TAB_DEFAULT: DeliveryHistoryTab =
  DeliveryReadControllerHistoryListTab.received;

export const DELIVERY_HISTORY_SORT_ORDER = Object.values(DeliveryReadControllerHistoryListSort);

export const DELIVERY_HISTORY_PRICE_SORTS = [
  DeliveryReadControllerHistoryListSort.price_asc,
  DeliveryReadControllerHistoryListSort.price_desc,
] as const satisfies readonly DeliveryReadControllerHistoryListSort[];

export const DELIVERY_HISTORY_CURRENCY_VALUES = Object.values(
  DeliveryReadControllerHistoryListCurrencyItem,
);

export const DELIVERY_HISTORY_ORDER_STATE_VALUES = Object.values(
  DeliveryReadControllerHistoryListOrderState,
);

export const deliveryHistoryRetiredParsers = {
  hasTrackingNumber: parseAsString,
  hasTrackingUrl: parseAsString,
};

const sortValues = Object.values(DeliveryReadControllerHistoryListSort);

export const deliveryHistoryParsers = {
  booksMax: parseAsInteger,
  booksMin: parseAsInteger,
  cancelledFrom: parseAsString,
  cancelledTo: parseAsString,
  currency: parseAsArrayOf(parseAsStringLiteral(DELIVERY_HISTORY_CURRENCY_VALUES)).withDefault([]),
  from: parseAsString,
  orderId: parseAsString,
  orderState: parseAsStringLiteral(DELIVERY_HISTORY_ORDER_STATE_VALUES),
  priceMax: parseAsFloat,
  priceMin: parseAsFloat,
  q: parseAsString.withDefault(""),
  receivedFrom: parseAsString,
  receivedTo: parseAsString,
  service: parseAsArrayOf(parseAsString).withDefault([]),
  sort: parseAsStringLiteral(sortValues).withDefault(DELIVERY_HISTORY_SORT_DEFAULT),
  store: parseAsArrayOf(parseAsString).withDefault([]),
  tab: parseAsStringLiteral(DELIVERY_HISTORY_TABS).withDefault(DELIVERY_HISTORY_TAB_DEFAULT),
  to: parseAsString,
};

export type DeliveryHistoryAdvancedState = Omit<DeliveryHistoryQueryState, "q" | "sort" | "tab">;

export type DeliveryHistoryFilterValues = Omit<
  DeliveryHistoryAdvancedState,
  "orderId" | "orderState"
>;

export type DeliveryHistoryListParams = Omit<DeliveryReadControllerHistoryListParams, "pageNumber">;

export type DeliveryHistoryQueryState = inferParserType<typeof deliveryHistoryParsers>;

type DeliveryHistoryRangeFlags = {
  books: boolean;
  cancelled: boolean;
  ordered: boolean;
  price: boolean;
  received: boolean;
};

export const DELIVERY_HISTORY_ADVANCED_RESET = {
  booksMax: null,
  booksMin: null,
  cancelledFrom: null,
  cancelledTo: null,
  currency: null,
  from: null,
  orderId: null,
  orderState: null,
  priceMax: null,
  priceMin: null,
  receivedFrom: null,
  receivedTo: null,
  service: null,
  store: null,
  to: null,
} satisfies Record<keyof DeliveryHistoryAdvancedState, null>;

export const DELIVERY_HISTORY_ADVANCED_EMPTY: DeliveryHistoryAdvancedState = {
  booksMax: null,
  booksMin: null,
  cancelledFrom: null,
  cancelledTo: null,
  currency: [],
  from: null,
  orderId: null,
  orderState: null,
  priceMax: null,
  priceMin: null,
  receivedFrom: null,
  receivedTo: null,
  service: [],
  store: [],
  to: null,
};

export const DELIVERY_HISTORY_FILTER_DEFAULTS: DeliveryHistoryFilterValues = {
  booksMax: null,
  booksMin: null,
  cancelledFrom: null,
  cancelledTo: null,
  currency: [],
  from: null,
  priceMax: null,
  priceMin: null,
  receivedFrom: null,
  receivedTo: null,
  service: [],
  store: [],
  to: null,
};

const historyFieldsDimension = filterFieldsDimension<DeliveryHistoryFilterValues>;

const HISTORY_FILTER_DIMENSIONS = {
  drilldown: [
    { id: "orderId", isActive: (state) => isStorableOrderId(state.orderId) },
    { id: "orderState", isActive: (state) => state.orderState !== null },
  ],
  panel: [
    historyFieldsDimension({ id: "store", keys: ["store"] }),
    historyFieldsDimension({ id: "service", keys: ["service"] }),
    historyFieldsDimension({ id: "ordered", keys: ["from", "to"] }),
    historyFieldsDimension({
      id: "terminal",
      keys: ["receivedFrom", "receivedTo", "cancelledFrom", "cancelledTo"],
    }),
    historyFieldsDimension({ id: "books", keys: ["booksMin", "booksMax"] }),
    historyFieldsDimension({ id: "currency", keys: ["currency"] }),
    { id: "total", isActive: (values) => resolveHistoryPriceCurrency(values) !== null },
  ],
} satisfies {
  drilldown: FilterDimension<DeliveryHistoryAdvancedState>[];
  panel: FilterDimension<DeliveryHistoryFilterValues>[];
};

export function canSortByHistoryTotal(state: Pick<DeliveryHistoryQueryState, "currency">): boolean {
  return state.currency.length === 1;
}

export function comparesHistoryPrices(sort: DeliveryReadControllerHistoryListSort): boolean {
  return DELIVERY_HISTORY_PRICE_SORTS.some((priceSort) => priceSort === sort);
}

export function countActiveHistoryDimensions({
  state,
  tab,
}: {
  state: DeliveryHistoryAdvancedState;
  tab: DeliveryHistoryTab;
}): number {
  const drilldownCount = countActiveDimensions(
    state,
    DELIVERY_HISTORY_ADVANCED_EMPTY,
    HISTORY_FILTER_DIMENSIONS.drilldown,
  );
  return drilldownCount + countHistoryFilters({ state, tab });
}

export function countHistoryFilters({
  state,
  tab,
}: {
  state: DeliveryHistoryAdvancedState;
  tab: DeliveryHistoryTab;
}): number {
  return countActiveDimensions(
    historyFilterValuesOf({ state, tab }),
    DELIVERY_HISTORY_FILTER_DEFAULTS,
    HISTORY_FILTER_DIMENSIONS.panel,
  );
}

export function hasActiveHistoryFilters({
  state,
  tab,
}: {
  state: DeliveryHistoryAdvancedState;
  tab: DeliveryHistoryTab;
}): boolean {
  return countActiveHistoryDimensions({ state, tab }) > 0;
}

export function hasActiveHistorySearch(state: Pick<DeliveryHistoryQueryState, "q">): boolean {
  return state.q.trim() !== "";
}

export function hasInvalidHistoryRange(values: DeliveryHistoryFilterValues): boolean {
  return ![
    { from: values.booksMin, to: values.booksMax },
    ...(isOrderTotalEditable(values.currency)
      ? [{ from: values.priceMin, to: values.priceMax }]
      : []),
    { from: parseRangeDay(values.from), to: parseRangeDay(values.to) },
    { from: parseRangeDay(values.receivedFrom), to: parseRangeDay(values.receivedTo) },
    { from: parseRangeDay(values.cancelledFrom), to: parseRangeDay(values.cancelledTo) },
  ].every((range) => isRangeValid(range));
}

export function historyFilterValuesOf({
  state,
  tab,
}: {
  state: DeliveryHistoryAdvancedState;
  tab: DeliveryHistoryTab;
}): DeliveryHistoryFilterValues {
  const terminal = historyTerminalRange({ state, tab });
  const isCancelledTab = tab === DeliveryReadControllerHistoryListTab.cancelled;

  return normalizeCurrencyPrice({
    booksMax: state.booksMax,
    booksMin: state.booksMin,
    cancelledFrom: isCancelledTab ? terminal.from : null,
    cancelledTo: isCancelledTab ? terminal.to : null,
    currency: state.currency,
    from: storableDay(state.from),
    priceMax: state.priceMax,
    priceMin: state.priceMin,
    receivedFrom: isCancelledTab ? null : terminal.from,
    receivedTo: isCancelledTab ? null : terminal.to,
    service: state.service,
    store: state.store,
    to: storableDay(state.to),
  });
}

export function historyRangeFlags(state: DeliveryHistoryAdvancedState): DeliveryHistoryRangeFlags {
  return {
    books: isInvertedRange({ from: state.booksMin, to: state.booksMax }),
    cancelled: isInvertedDayRange(state.cancelledFrom, state.cancelledTo),
    ordered: isInvertedDayRange(state.from, state.to),
    price: isInvertedRange({ from: state.priceMin, to: state.priceMax }),
    received: isInvertedDayRange(state.receivedFrom, state.receivedTo),
  };
}

export function historyTerminalRange({
  state,
  tab,
}: {
  state: DeliveryHistoryAdvancedState;
  tab: DeliveryHistoryTab;
}): { from: Nullable<string>; isInverted: boolean; to: Nullable<string> } {
  const flags = historyRangeFlags(state);

  if (tab === DeliveryReadControllerHistoryListTab.cancelled) {
    return {
      from: storableDay(state.cancelledFrom),
      isInverted: flags.cancelled,
      to: storableDay(state.cancelledTo),
    };
  }

  return {
    from: storableDay(state.receivedFrom),
    isInverted: flags.received,
    to: storableDay(state.receivedTo),
  };
}

export function isKnownHistorySort(value: string): boolean {
  return sortValues.some((sort) => sort === value);
}

export function isKnownHistoryTab(value: string): boolean {
  return DELIVERY_HISTORY_TABS.some((tab) => tab === value);
}

export function resolveHistoryPriceCurrency(
  state: Pick<DeliveryHistoryAdvancedState, "currency" | "priceMax" | "priceMin">,
): Nullable<DeliveryReadControllerHistoryListPriceCurrency> {
  const [only] = state.currency;
  if (only === undefined || state.currency.length > 1) return null;
  if (state.priceMin === null && state.priceMax === null) return null;
  if (isInvertedRange({ from: state.priceMin, to: state.priceMax })) return null;
  return only;
}

export function resolveHistorySort(
  state: Pick<DeliveryHistoryQueryState, "currency" | "sort">,
): DeliveryReadControllerHistoryListSort {
  if (!comparesHistoryPrices(state.sort)) return state.sort;
  return canSortByHistoryTotal(state) ? state.sort : DELIVERY_HISTORY_SORT_DEFAULT;
}

export function toDeliveryHistoryListParams(
  state: DeliveryHistoryQueryState,
): DeliveryHistoryListParams {
  const search = state.q.trim();
  const flags = historyRangeFlags(state);
  const terminal = historyTerminalRange({ state, tab: state.tab });
  const priceCurrency = resolveHistoryPriceCurrency(state);
  const terminalKeys = TERMINAL_RANGE_KEYS[state.tab];

  return {
    currency: state.currency,
    ...(isStorableOrderId(state.orderId) ? { orderId: state.orderId } : {}),
    ...(state.orderState === null ? {} : { orderState: state.orderState }),
    pageSize: DELIVERY_HISTORY_PAGE_SIZE,
    service: state.service,
    sort: resolveHistorySort(state),
    store: state.store,
    tab: state.tab,
    ...(search === "" ? {} : { search }),
    ...(flags.ordered ? {} : dayBound("from", state.from)),
    ...(flags.ordered ? {} : dayBound("to", state.to)),
    ...(terminal.isInverted ? {} : dayBound(terminalKeys.from, terminal.from)),
    ...(terminal.isInverted ? {} : dayBound(terminalKeys.to, terminal.to)),
    ...(flags.books || state.booksMin === null ? {} : { booksMin: state.booksMin }),
    ...(flags.books || state.booksMax === null ? {} : { booksMax: state.booksMax }),
    ...(priceCurrency === null
      ? {}
      : {
          priceCurrency,
          ...(state.priceMin === null ? {} : { priceMin: state.priceMin }),
          ...(state.priceMax === null ? {} : { priceMax: state.priceMax }),
        }),
  };
}

const TERMINAL_RANGE_KEYS = {
  cancelled: { from: "cancelledFrom", to: "cancelledTo" },
  received: { from: "receivedFrom", to: "receivedTo" },
} as const satisfies Record<
  DeliveryHistoryTab,
  { from: keyof DeliveryHistoryListParams; to: keyof DeliveryHistoryListParams }
>;

function dayBound(
  key: "cancelledFrom" | "cancelledTo" | "from" | "receivedFrom" | "receivedTo" | "to",
  value: Nullable<string>,
): Partial<DeliveryHistoryListParams> {
  return isStorableDay(value) ? { [key]: value } : {};
}
