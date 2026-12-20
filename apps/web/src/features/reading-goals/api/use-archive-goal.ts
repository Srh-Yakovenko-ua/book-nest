import type { ReadingGoalView } from "@app/shared";

import { ReadingGoalViewSchema } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { classifyMutationError } from "@/lib/api-errors";
import { readingGoalsControllerArchive } from "@/shared/api/generated/endpoints/reading-goals/reading-goals";

import { goalChangeEffects } from "./goal-change-effects";

type ArchiveGoalVariables = {
  goalId: string;
};

export function useArchiveGoal() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ goalId }: ArchiveGoalVariables): Promise<ReadingGoalView> => {
      const response = await readingGoalsControllerArchive(goalId);
      return ReadingGoalViewSchema.parse(response);
    },
    onError: (error) => {
      if (classifyMutationError(error).kind !== "unknown") return;
      void goalChangeEffects.goalsChanged(queryClient, { change: "archived" });
    },
    onSuccess: () => {
      void goalChangeEffects.goalsChanged(queryClient, { change: "archived" });
    },
  });
}
