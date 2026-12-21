import type { QuotesFacetsView } from "@app/shared";

import { QuotesFacetsViewSchema } from "@app/shared";
import { useQuery } from "@tanstack/react-query";

import { quotesControllerFacets } from "@/shared/api/generated/endpoints/quotes/quotes";

import type { QuotesFacetsParams } from "../model/quotes-query";

import { quoteKeys, sharesQuotesHiddenSearch } from "./quote-keys";

export function useQuotesFacets(params: QuotesFacetsParams) {
  return useQuery({
    placeholderData: (previousData: QuotesFacetsView | undefined, previousQuery) =>
      sharesQuotesHiddenSearch({ next: params, previous: previousQuery?.queryKey })
        ? previousData
        : undefined,
    queryFn: async ({ signal }): Promise<QuotesFacetsView> =>
      QuotesFacetsViewSchema.parse(await quotesControllerFacets(params, { signal })),
    queryKey: quoteKeys.facets(params),
  });
}
