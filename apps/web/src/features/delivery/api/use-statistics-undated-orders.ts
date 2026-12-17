import type { StatisticsUndatedOrders } from "../model/statistics-empty";
import type { DeliveryStatisticsQueryState } from "../model/statistics-params";

import { toStatisticsUndatedOrders } from "../model/statistics-empty";
import { toDeliveryStatisticsParams } from "../model/statistics-params";
import { toStatisticsScopeState } from "../model/statistics-scope-state";
import { useStatistics } from "./use-statistics";

export function useStatisticsUndatedOrders({
  enabled,
  state,
  today,
}: {
  enabled: boolean;
  state: DeliveryStatisticsQueryState;
  today: string;
}): StatisticsUndatedOrders {
  const allTimeParams = toDeliveryStatisticsParams({ ...state, period: "all_time" }, today);
  const probe = useStatistics(allTimeParams, { enabled });
  return toStatisticsUndatedOrders(toStatisticsScopeState({ query: probe }));
}
