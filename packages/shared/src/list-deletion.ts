import { z } from "zod";

import { LIST_ERROR_CODES } from "./lists.js";

export const ListDeletionRetainedGoalsSchema = z.object({
  archived: z.number().int().nonnegative(),
  completed: z.number().int().nonnegative(),
  expired: z.number().int().nonnegative(),
});

export type ListDeletionRetainedGoals = z.infer<typeof ListDeletionRetainedGoalsSchema>;

export const ListDeletionPreviewSchema = z.discriminatedUnion("eligibility", [
  z.object({
    eligibility: z.literal("eligible"),
    listId: z.string(),
    retainedGoals: ListDeletionRetainedGoalsSchema,
  }),
  z.object({
    activeGoalId: z.string(),
    code: z.literal(LIST_ERROR_CODES.deleteActiveGoal),
    eligibility: z.literal("blocked"),
    listId: z.string(),
    retainedGoals: ListDeletionRetainedGoalsSchema,
  }),
  z.object({
    code: z.literal(LIST_ERROR_CODES.deleteGoalStatusUnavailable),
    eligibility: z.literal("unavailable"),
    listId: z.string(),
  }),
]);

export type ListDeletionPreview = z.infer<typeof ListDeletionPreviewSchema>;
