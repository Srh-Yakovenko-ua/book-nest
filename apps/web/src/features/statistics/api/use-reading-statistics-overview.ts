"use client";

import type { ReadingStatisticsOverview } from "@app/shared";

import { ReadingStatisticsOverviewSchema } from "@app/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import type { StatisticsControllerGetOverviewParams } from "@/shared/api/generated/model";

import { statisticsControllerGetOverview } from "@/shared/api/generated/endpoints/statistics/statistics";

import { statisticsKeys } from "./statistics-keys";

export function useReadingStatisticsOverview(
  params: StatisticsControllerGetOverviewParams,
  options: { enabled?: boolean } = {},
) {
  const enabled = options.enabled ?? true;

  return useQuery({
    enabled,
    placeholderData: enabled ? keepPreviousData : undefined,
    queryFn: async ({ signal }): Promise<ReadingStatisticsOverview> =>
      ReadingStatisticsOverviewSchema.parse(
        await statisticsControllerGetOverview(params, { signal }),
      ),
    queryKey: statisticsKeys.overview(params),
  });
}
