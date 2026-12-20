import type { ListDeletionPreview } from "@app/shared";

import { LIST_ERROR_CODES } from "@app/shared";

import type { ListGoalEligibility } from "../../reading-goals/eligibility.js";

import { assertNever } from "../../../core/assert-never.js";

export function toListDeletionPreview({
  eligibility,
  listId,
}: {
  eligibility: ListGoalEligibility;
  listId: string;
}): ListDeletionPreview {
  switch (eligibility.kind) {
    case "blocked":
      return {
        activeGoalId: eligibility.activeGoalId,
        code: LIST_ERROR_CODES.deleteActiveGoal,
        eligibility: "blocked",
        listId,
        retainedGoals: eligibility.retainedGoals,
      };
    case "eligible":
      return { eligibility: "eligible", listId, retainedGoals: eligibility.retainedGoals };
    case "unavailable":
      return {
        code: LIST_ERROR_CODES.deleteGoalStatusUnavailable,
        eligibility: "unavailable",
        listId,
      };
    default:
      return assertNever(eligibility);
  }
}
