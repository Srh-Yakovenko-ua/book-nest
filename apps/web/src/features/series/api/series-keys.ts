import type {
  SeriesCharactersControllerListParams,
  SeriesControllerFavoriteContinuationsParams,
  SeriesControllerSearchParams,
} from "@/shared/api/generated/model";

import { matchesApiRoot } from "@/lib/query-keys";

export type SeriesListParams = SeriesControllerSearchParams & { pageSize: number };

const SERIES_ROOT = "/api/series";
const SERIES_WRITES = [SERIES_ROOT, "write"] as const;

export const seriesWriteKeys = {
  all: SERIES_WRITES,
  one: (seriesId: string) => [...SERIES_WRITES, seriesId] as const,
};

export const seriesKeys = {
  allCharactersScope: () => [SERIES_ROOT, "characters"] as const,
  allReadingContextsScope: () => [SERIES_ROOT, "reading-context"] as const,
  characters: (seriesId: string, params: SeriesCharactersControllerListParams) =>
    [...seriesKeys.charactersScope(seriesId), params] as const,
  charactersScope: (seriesId: string) => [...seriesKeys.allCharactersScope(), seriesId] as const,
  defaultReadingContext: (seriesId: string) =>
    [...seriesKeys.allReadingContextsScope(), seriesId, "default"] as const,
  detail: (id: string) => [SERIES_ROOT, "detail", id] as const,
  favoriteContinuations: (params: SeriesControllerFavoriteContinuationsParams) =>
    [`${SERIES_ROOT}/favorite-continuations`, params] as const,
  list: (params: SeriesListParams) => [SERIES_ROOT, "list", params] as const,
  orderCheckPreference: (seriesId: string) =>
    [`${SERIES_ROOT}/${seriesId}/order-check-preference`] as const,
  overview: [SERIES_ROOT, "overview"] as const,
  picker: (params: SeriesListParams) => [...seriesKeys.pickerScope(), params] as const,
  pickerScope: () => [SERIES_ROOT, "picker"] as const,
  root: [SERIES_ROOT] as const,
  search: ({ authorIds, search }: { authorIds: readonly string[]; search: string }) =>
    [...seriesKeys.searchScope(), search, authorIds] as const,
  searchScope: () => [SERIES_ROOT, "search"] as const,
};

export const matchesSeriesKey = matchesApiRoot(SERIES_ROOT);
