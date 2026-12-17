"use client";

import type { ReadingStatisticsOverview } from "@app/shared";

import { useLibraryPresence } from "@/features/books";

import type {
  StatisticsAllTimeOverview,
  StatisticsPresenceSignal,
  StatisticsReadingPresence,
} from "../model/statistics-reading-presence";
import type { StatisticsScopeState } from "../model/statistics-scope-state";

import { useReadingStatisticsOverview } from "../api/use-reading-statistics-overview";
import {
  needsAllTimeOverview,
  resolveStatisticsReadingPresence,
  STATISTICS_ALL_TIME_OVERVIEW_PARAMS,
} from "../model/statistics-reading-presence";
import { toStatisticsScopeState } from "../model/statistics-scope-state";

export function useStatisticsReadingPresence({
  selected,
  signal,
}: {
  selected: ReadingStatisticsOverview;
  signal: StatisticsPresenceSignal;
}): StatisticsReadingPresence {
  const allTimeQuery = useReadingStatisticsOverview(STATISTICS_ALL_TIME_OVERVIEW_PARAMS, {
    enabled: needsAllTimeOverview({ selected, signal }),
  });
  const library = useLibraryPresence();

  return resolveStatisticsReadingPresence({
    allTime: toAllTimeOverview(toStatisticsScopeState({ query: allTimeQuery })),
    library,
    selected,
    signal,
  });
}

function toAllTimeOverview(
  scope: StatisticsScopeState<ReadingStatisticsOverview>,
): StatisticsAllTimeOverview {
  if (scope.data !== undefined) return { kind: "ready", overview: scope.data };
  if (scope.isInitialError) return { kind: "error", retry: scope.retry };
  return { kind: "pending" };
}
