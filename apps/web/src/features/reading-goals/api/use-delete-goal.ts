import { useMutation, useQueryClient } from "@tanstack/react-query";

import { classifyMutationError } from "@/lib/api-errors";
import { readingGoalsControllerDelete } from "@/shared/api/generated/endpoints/reading-goals/reading-goals";

import { goalChangeEffects } from "./goal-change-effects";

type DeleteGoalVariables = {
  goalId: string;
};

export function useDeleteGoal() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ goalId }: DeleteGoalVariables): Promise<void> => {
      await readingGoalsControllerDelete(goalId);
    },
    onError: (error) => {
      if (classifyMutationError(error).kind !== "unknown") return;
      void goalChangeEffects.goalsChanged(queryClient, { change: "deleted" });
    },
    onSuccess: (_result, { goalId }) => {
      void goalChangeEffects.goalRemoved(queryClient, goalId);
    },
  });
}
