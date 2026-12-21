import type { BookOrderStatisticsView } from "@app/shared";

import { BookOrderStatisticsViewSchema } from "@app/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import type { BookOrdersControllerStatisticsParams } from "@/shared/api/generated/model";

import { bookOrdersControllerStatistics } from "@/shared/api/generated/endpoints/book-orders/book-orders";

import { deliveryKeys } from "./delivery-keys";

export function useStatistics(params: BookOrdersControllerStatisticsParams) {
  return useQuery({
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }): Promise<BookOrderStatisticsView> =>
      BookOrderStatisticsViewSchema.parse(await bookOrdersControllerStatistics(params, { signal })),
    queryKey: deliveryKeys.statistics.overview(params),
  });
}
