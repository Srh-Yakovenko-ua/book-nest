import type { Nullable, SeriesView } from "@app/shared";

import { normalizeName, PaginatedSeriesSchema } from "@app/shared";

import { seriesControllerSearch } from "@/shared/api/generated/endpoints/series/series";

const NAME_LOOKUP_PAGE_SIZE = 50;

export async function findSeriesByName(name: string): Promise<Nullable<SeriesView>> {
  const wanted = normalizeName(name);
  let pageNumber = 1;
  let pagesCount = 1;

  while (pageNumber <= pagesCount) {
    const response = await seriesControllerSearch({
      pageNumber,
      pageSize: NAME_LOOKUP_PAGE_SIZE,
      search: wanted,
    });
    const page = PaginatedSeriesSchema.parse(response);
    const match = page.items.find((series) => normalizeName(series.name) === wanted);
    if (match !== undefined) return match;
    pagesCount = page.pagesCount;
    pageNumber += 1;
  }
  return null;
}
