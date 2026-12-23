import type { UpdateReadingGoalInput } from "@app/shared";

import { ReadingGoalDetailSchema } from "@app/shared";
import { useQueryClient } from "@tanstack/react-query";

import { readingGoalsControllerFindOne } from "@/shared/api/generated/endpoints/reading-goals/reading-goals";

import { isGoalPatchSaved } from "../model/goal-form";
import { goalChangeEffects } from "./goal-change-effects";

export function useConfirmGoalUpdate() {
  const queryClient = useQueryClient();

  return async ({
    goalId,
    patch,
  }: {
    goalId: string;
    patch: UpdateReadingGoalInput;
  }): Promise<boolean> => {
    const saved = ReadingGoalDetailSchema.parse(await readingGoalsControllerFindOne(goalId));
    if (!isGoalPatchSaved({ patch, saved })) return false;
    void goalChangeEffects.goalsChanged(queryClient, { change: "updated" });
    return true;
  };
}
