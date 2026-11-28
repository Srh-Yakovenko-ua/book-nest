import type { CollectionPresence } from "@/lib/collection-presence";

import { toCollectionPresence } from "@/lib/collection-presence";

import { GOALS_QUERY } from "../model/goals-query";
import { useGoalsCatalog } from "./use-goals-catalog";

const GOALS_PRESENCE_PARAMS = { limit: 1, sort: GOALS_QUERY.sortDefault } as const;

export function useGoalsPresence(): CollectionPresence {
  const catalog = useGoalsCatalog(GOALS_PRESENCE_PARAMS);
  return toCollectionPresence({
    query: catalog,
    total: (data) => data.pages[0]?.items.length ?? 0,
  });
}
