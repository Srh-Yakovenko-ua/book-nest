import type { z } from "zod";

import { PaginatedQuotesSchema } from "@app/shared";
import { useInfiniteQuery } from "@tanstack/react-query";

import { quotesControllerList } from "@/shared/api/generated/endpoints/quotes/quotes";

import type { QuotesListParams } from "../model/quotes-query";

import { quoteKeys, sharesQuotesHiddenSearch } from "./quote-keys";

export type QuotesPage = z.infer<typeof PaginatedQuotesSchema>;

export function useQuotes(params: QuotesListParams) {
  return useInfiniteQuery({
    getNextPageParam: (lastPage: QuotesPage) =>
      lastPage.page < lastPage.pagesCount ? lastPage.page + 1 : undefined,
    initialPageParam: 1,
    placeholderData: (previousData, previousQuery) =>
      sharesQuotesHiddenSearch({ next: params, previous: previousQuery?.queryKey })
        ? previousData
        : undefined,
    queryFn: async ({ pageParam, signal }): Promise<QuotesPage> =>
      PaginatedQuotesSchema.parse(
        await quotesControllerList({ ...params, pageNumber: pageParam }, { signal }),
      ),
    queryKey: quoteKeys.list(params),
  });
}
