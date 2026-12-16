import type { InTransitAttentionReason, Nullable } from "@app/shared";

import {
  ActiveMoneyAgeBucketSchema,
  IN_TRANSIT_ATTENTION_FILTER,
  InTransitAttentionReasonSchema,
} from "@app/shared";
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
  DeliveryReadControllerInTransitListParams,
  DeliveryReadControllerInTransitListPriceCurrency,
  DeliveryReadControllerInTransitQuickCountsParams,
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
  DeliveryReadControllerInTransitListCurrencyItem,
  DeliveryReadControllerInTransitListFilter,
  DeliveryReadControllerInTransitListOrderState,
  DeliveryReadControllerInTransitListSort,
  DeliveryReadControllerInTransitListStructureItem,
} from "@/shared/api/generated/model";

import { isOrderTotalEditable } from "./order-total-gate";

export const DELIVERY_PAGE_SIZE = 24;
export const DELIVERY_FILTER_DEFAULT = DeliveryReadControllerInTransitListFilter.all;
export const DELIVERY_SORT_DEFAULT = DeliveryReadControllerInTransitListSort.closest_delivery;

export const DELIVERY_PRIMARY_FILTERS = [
  DeliveryReadControllerInTransitListFilter.all,
  DeliveryReadControllerInTransitListFilter.ordered,
  DeliveryReadControllerInTransitListFilter.in_transit,
  DeliveryReadControllerInTransitListFilter.ready_for_pickup,
  DeliveryReadControllerInTransitListFilter.delayed,
] as const satisfies readonly DeliveryReadControllerInTransitListFilter[];

export const DELIVERY_CURRENCY_VALUES = Object.values(
  DeliveryReadControllerInTransitListCurrencyItem,
);
export const DELIVERY_STRUCTURE_VALUES = Object.values(
  DeliveryReadControllerInTransitListStructureItem,
);
export const DELIVERY_ORDER_STATE_VALUES = Object.values(
  DeliveryReadControllerInTransitListOrderState,
);

export type DeliveryFilterCounts = Record<DeliveryPrimaryFilter, number>;

export type DeliveryPrimaryFilter = (typeof DELIVERY_PRIMARY_FILTERS)[number];

export const DELIVERY_SORT_ORDER = Object.values(DeliveryReadControllerInTransitListSort);

const filterValues = Object.values(DeliveryReadControllerInTransitListFilter);
const sortValues = Object.values(DeliveryReadControllerInTransitListSort);

export const DELIVERY_AGE_BUCKETS = ActiveMoneyAgeBucketSchema.options;

export const deliveryQueryParsers = {
  ageBucket: parseAsStringLiteral(DELIVERY_AGE_BUCKETS),
  booksMax: parseAsInteger,
  booksMin: parseAsInteger,
  currency: parseAsArrayOf(parseAsStringLiteral(DELIVERY_CURRENCY_VALUES)).withDefault([]),
  expectedFrom: parseAsString,
  expectedTo: parseAsString,
  filter: parseAsStringLiteral(filterValues).withDefault(DELIVERY_FILTER_DEFAULT),
  orderedFrom: parseAsString,
  orderedTo: parseAsString,
  orderId: parseAsString,
  orderState: parseAsStringLiteral(DELIVERY_ORDER_STATE_VALUES),
  priceMax: parseAsFloat,
  priceMin: parseAsFloat,
  q: parseAsString.withDefault(""),
  service: parseAsArrayOf(parseAsString).withDefault([]),
  sort: parseAsStringLiteral(sortValues).withDefault(DELIVERY_SORT_DEFAULT),
  store: parseAsArrayOf(parseAsString).withDefault([]),
  structure: parseAsArrayOf(parseAsStringLiteral(DELIVERY_STRUCTURE_VALUES)).withDefault([]),
};

export type DeliveryAdvancedState = Omit<DeliveryQueryState, "filter" | "q" | "sort">;

export type DeliveryFilterValues = Omit<DeliveryAdvancedState, "orderId" | "orderState">;

export type DeliveryListParams = Omit<DeliveryReadControllerInTransitListParams, "pageNumber">;

export type DeliveryQueryState = inferParserType<typeof deliveryQueryParsers>;

type DeliveryRangeFlags = {
  books: boolean;
  expected: boolean;
  ordered: boolean;
  price: boolean;
};

export const DELIVERY_ADVANCED_RESET = {
  ageBucket: null,
  booksMax: null,
  booksMin: null,
  currency: null,
  expectedFrom: null,
  expectedTo: null,
  orderedFrom: null,
  orderedTo: null,
  orderId: null,
  orderState: null,
  priceMax: null,
  priceMin: null,
  service: null,
  store: null,
  structure: null,
} satisfies Record<keyof DeliveryAdvancedState, null>;

export const DELIVERY_ADVANCED_EMPTY: DeliveryAdvancedState = {
  ageBucket: null,
  booksMax: null,
  booksMin: null,
  currency: [],
  expectedFrom: null,
  expectedTo: null,
  orderedFrom: null,
  orderedTo: null,
  orderId: null,
  orderState: null,
  priceMax: null,
  priceMin: null,
  service: [],
  store: [],
  structure: [],
};

export const DELIVERY_FILTER_DEFAULTS: DeliveryFilterValues = {
  ageBucket: null,
  booksMax: null,
  booksMin: null,
  currency: [],
  expectedFrom: null,
  expectedTo: null,
  orderedFrom: null,
  orderedTo: null,
  priceMax: null,
  priceMin: null,
  service: [],
  store: [],
  structure: [],
};

const deliveryFieldsDimension = filterFieldsDimension<DeliveryFilterValues>;

const DELIVERY_FILTER_DIMENSIONS = {
  drilldown: [
    { id: "orderId", isActive: (state) => isStorableOrderId(state.orderId) },
    { id: "orderState", isActive: (state) => state.orderState !== null },
  ],
  panel: [
    deliveryFieldsDimension({ id: "structure", keys: ["structure"] }),
    deliveryFieldsDimension({ id: "store", keys: ["store"] }),
    deliveryFieldsDimension({ id: "service", keys: ["service"] }),
    deliveryFieldsDimension({ id: "ordered", keys: ["orderedFrom", "orderedTo"] }),
    deliveryFieldsDimension({ id: "ageBucket", keys: ["ageBucket"] }),
    deliveryFieldsDimension({ id: "expected", keys: ["expectedFrom", "expectedTo"] }),
    deliveryFieldsDimension({ id: "books", keys: ["booksMin", "booksMax"] }),
    deliveryFieldsDimension({ id: "currency", keys: ["currency"] }),
    { id: "total", isActive: (values) => resolveDeliveryPriceCurrency(values) !== null },
  ],
} satisfies {
  drilldown: FilterDimension<DeliveryAdvancedState>[];
  panel: FilterDimension<DeliveryFilterValues>[];
};

export function canSortByOrderTotal(state: Pick<DeliveryQueryState, "currency">): boolean {
  return state.currency.length === 1;
}

export function countActiveDeliveryDimensions(state: DeliveryAdvancedState): number {
  const drilldownCount = countActiveDimensions(
    state,
    DELIVERY_ADVANCED_EMPTY,
    DELIVERY_FILTER_DIMENSIONS.drilldown,
  );
  return drilldownCount + countDeliveryFilters(state);
}

export function countDeliveryFilters(state: DeliveryAdvancedState): number {
  return countActiveDimensions(
    deliveryFilterValuesOf(state),
    DELIVERY_FILTER_DEFAULTS,
    DELIVERY_FILTER_DIMENSIONS.panel,
  );
}

export function deliveryFilterValuesOf(state: DeliveryAdvancedState): DeliveryFilterValues {
  return normalizeCurrencyPrice({
    ageBucket: state.ageBucket,
    booksMax: state.booksMax,
    booksMin: state.booksMin,
    currency: state.currency,
    expectedFrom: storableDay(state.expectedFrom),
    expectedTo: storableDay(state.expectedTo),
    orderedFrom: storableDay(state.orderedFrom),
    orderedTo: storableDay(state.orderedTo),
    priceMax: state.priceMax,
    priceMin: state.priceMin,
    service: state.service,
    store: state.store,
    structure: state.structure,
  });
}

export function deliveryRangeFlags(state: DeliveryAdvancedState): DeliveryRangeFlags {
  return {
    books: isInvertedRange({ from: state.booksMin, to: state.booksMax }),
    expected: isInvertedDayRange(state.expectedFrom, state.expectedTo),
    ordered: isInvertedDayRange(state.orderedFrom, state.orderedTo),
    price: isInvertedRange({ from: state.priceMin, to: state.priceMax }),
  };
}

export function hasActiveDeliveryFilters(state: DeliveryQueryState): boolean {
  return state.filter !== DELIVERY_FILTER_DEFAULT || countActiveDeliveryDimensions(state) > 0;
}

export function hasActiveDeliverySearch(state: DeliveryQueryState): boolean {
  return state.q.trim() !== "";
}

export function hasInvalidDeliveryRange(values: DeliveryFilterValues): boolean {
  return ![
    { from: values.booksMin, to: values.booksMax },
    ...(isOrderTotalEditable(values.currency)
      ? [{ from: values.priceMin, to: values.priceMax }]
      : []),
    { from: parseRangeDay(values.orderedFrom), to: parseRangeDay(values.orderedTo) },
    { from: parseRangeDay(values.expectedFrom), to: parseRangeDay(values.expectedTo) },
  ].every((range) => isRangeValid(range));
}

export function isDeliveryPrimaryFilter(
  filter: DeliveryReadControllerInTransitListFilter,
): filter is DeliveryPrimaryFilter {
  return DELIVERY_PRIMARY_FILTERS.some((value) => value === filter);
}

export function resolveDeliveryPriceCurrency(
  state: Pick<DeliveryAdvancedState, "currency" | "priceMax" | "priceMin">,
): Nullable<DeliveryReadControllerInTransitListPriceCurrency> {
  const [only] = state.currency;
  if (only === undefined || state.currency.length > 1) return null;
  if (state.priceMin === null && state.priceMax === null) return null;
  if (isInvertedRange({ from: state.priceMin, to: state.priceMax })) return null;
  return only;
}

export function resolveDeliverySort(
  state: Pick<DeliveryQueryState, "currency" | "sort">,
): DeliveryQueryState["sort"] {
  if (state.sort !== DeliveryReadControllerInTransitListSort.price) return state.sort;
  return canSortByOrderTotal(state) ? state.sort : DELIVERY_SORT_DEFAULT;
}

export function toDeliveryAttentionReason(
  filter: DeliveryReadControllerInTransitListFilter,
): Nullable<InTransitAttentionReason> {
  return (
    InTransitAttentionReasonSchema.options.find(
      (reason) => IN_TRANSIT_ATTENTION_FILTER[reason] === filter,
    ) ?? null
  );
}

export function toDeliveryListParams(state: DeliveryQueryState): DeliveryListParams {
  const search = state.q.trim();
  const flags = deliveryRangeFlags(state);
  const priceCurrency = resolveDeliveryPriceCurrency(state);

  return {
    currency: state.currency,
    filter: state.filter,
    ...(state.ageBucket === null ? {} : { ageBucket: state.ageBucket }),
    ...(isStorableOrderId(state.orderId) ? { orderId: state.orderId } : {}),
    ...(state.orderState === null ? {} : { orderState: state.orderState }),
    pageSize: DELIVERY_PAGE_SIZE,
    service: state.service,
    sort: resolveDeliverySort(state),
    store: state.store,
    structure: state.structure,
    ...(search === "" ? {} : { search }),
    ...(flags.ordered ? {} : dayBound("orderedFrom", state.orderedFrom)),
    ...(flags.ordered ? {} : dayBound("orderedTo", state.orderedTo)),
    ...(flags.expected ? {} : dayBound("expectedFrom", state.expectedFrom)),
    ...(flags.expected ? {} : dayBound("expectedTo", state.expectedTo)),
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

export function toInTransitQuickCountsParams(
  listParams: DeliveryListParams,
): DeliveryReadControllerInTransitQuickCountsParams {
  const { filter: _filter, pageSize: _pageSize, sort: _sort, ...countFilters } = listParams;
  return countFilters;
}

function dayBound(
  key: "expectedFrom" | "expectedTo" | "orderedFrom" | "orderedTo",
  value: Nullable<string>,
): Partial<DeliveryListParams> {
  return isStorableDay(value) ? { [key]: value } : {};
}
