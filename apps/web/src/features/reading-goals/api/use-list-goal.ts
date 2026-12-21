import type { Nullable, ReadingGoalView } from "@app/shared";

import { ReadingGoalViewSchema } from "@app/shared";
import { queryOptions, useQuery } from "@tanstack/react-query";

import { readingGoalsControllerFindByList } from "@/shared/api/generated/endpoints/reading-goals/reading-goals";

import { goalKeys } from "./goal-keys";

const ListGoalSchema = ReadingGoalViewSchema.nullable();

export function listGoalQueryOptions(listId: string) {
  return queryOptions({
    queryFn: async ({ signal }): Promise<Nullable<ReadingGoalView>> => {
      const response: unknown = await readingGoalsControllerFindByList(listId, { signal });
      return ListGoalSchema.parse(response ?? null);
    },
    queryKey: goalKeys.forList(listId),
  });
}

export function useListGoal(listId: string) {
  return useQuery(listGoalQueryOptions(listId));
}
