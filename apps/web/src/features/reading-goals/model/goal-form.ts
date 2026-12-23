import type {
  CreateReadingGoalInput,
  Nullable,
  ReadingGoalCreationPreviewQuery,
  ReadingGoalView,
  UpdateReadingGoalInput,
} from "@app/shared";

import {
  collapseSpaces,
  noHtmlTags,
  READING_GOAL_NAME_MAX,
  READING_GOAL_TARGET_MAX,
} from "@app/shared";
import { addMonths, endOfMonth, endOfYear, isAfter, parseISO, startOfDay } from "date-fns";
import { z } from "zod";

import { dateToIsoDay, ISO_DAY, isoDayToDate } from "@/lib/iso-day";

export const GOAL_FORM = {
  deadlineShortcutMonths: 3,
  maxTargetCount: READING_GOAL_TARGET_MAX,
  minTargetCount: 1,
  nameMax: READING_GOAL_NAME_MAX,
  suggestedTargetCount: 5,
  targetPresets: [3, 5, 10],
} as const;

export type GoalFormMessages = {
  deadlinePast: string;
  nameHtml: string;
  nameMax: string;
  required: string;
  targetMax: string;
  targetMin: string;
  targetWhole: string;
};

export type GoalFormValues = {
  deadline: string;
  name: string;
  targetCount: number;
};

type GoalDeadlineShortcut = {
  kind: "endOfMonth" | "endOfYear" | "inMonths";
  value: string;
};

type GoalTargetPreset = {
  kind: "all" | "count" | "max";
  value: number;
};

export function createGoalFormSchema({
  bookCount,
  initialDeadline,
  messages,
  today,
}: {
  bookCount: number;
  initialDeadline: string;
  messages: GoalFormMessages;
  today: string;
}) {
  return z.object({
    deadline: z
      .string({ error: messages.required })
      .min(1, { error: messages.required })
      .refine((value) => value === initialDeadline || isAfterToday({ today, value }), {
        error: messages.deadlinePast,
      }),
    name: z
      .string()
      .max(GOAL_FORM.nameMax, { error: messages.nameMax })
      .refine(noHtmlTags, { error: messages.nameHtml }),
    targetCount: z
      .number({ error: messages.required })
      .int({ error: messages.targetWhole })
      .min(GOAL_FORM.minTargetCount, { error: messages.targetMin })
      .max(maxTargetCount(bookCount), { error: messages.targetMax }),
  });
}

export function goalDeadlineShortcuts(today: Date): GoalDeadlineShortcut[] {
  const candidates: { date: Date; kind: GoalDeadlineShortcut["kind"] }[] = [
    { date: endOfMonth(today), kind: "endOfMonth" },
    { date: addMonths(today, GOAL_FORM.deadlineShortcutMonths), kind: "inMonths" },
    { date: endOfYear(today), kind: "endOfYear" },
  ];

  return candidates
    .filter(({ date }) => isAfter(startOfDay(date), startOfDay(today)))
    .map(({ date, kind }) => ({ kind, value: dateToIsoDay(date) }))
    .filter(
      (shortcut, index, shortcuts) =>
        shortcuts.findIndex((other) => other.value === shortcut.value) === index,
    );
}

export function goalFormDefaults({
  bookCount,
  goal,
}: {
  bookCount: number;
  goal: Nullable<ReadingGoalView>;
}): GoalFormValues {
  if (goal === null) {
    return { deadline: "", name: "", targetCount: suggestedTargetCount(bookCount) };
  }
  return { deadline: goal.deadline, name: goal.name ?? "", targetCount: goal.targetCount };
}

export function goalTargetPresets(bookCount: number): GoalTargetPreset[] {
  if (bookCount < GOAL_FORM.minTargetCount) return [];

  const max = maxTargetCount(bookCount);
  const counts = GOAL_FORM.targetPresets
    .filter((count) => count <= max)
    .map((count): GoalTargetPreset => ({ kind: "count", value: count }));

  if (counts.some((preset) => preset.value === max)) return counts;
  return [...counts, { kind: max === bookCount ? "all" : "max", value: max }];
}

export function hasGoalChanges(input: UpdateReadingGoalInput): boolean {
  return Object.keys(input).length > 0;
}

export function isGoalPatchSaved({
  patch,
  saved,
}: {
  patch: UpdateReadingGoalInput;
  saved: Pick<ReadingGoalView, "deadline" | "name" | "targetCount">;
}): boolean {
  return (
    (patch.deadline === undefined || patch.deadline === saved.deadline) &&
    (patch.name === undefined || patch.name === saved.name) &&
    (patch.targetCount === undefined || patch.targetCount === saved.targetCount)
  );
}

export function maxTargetCount(bookCount: number): number {
  return Math.max(GOAL_FORM.minTargetCount, Math.min(GOAL_FORM.maxTargetCount, bookCount));
}

export function reachesTargetOnCreation({
  countedCount,
  targetCount,
}: {
  countedCount: number;
  targetCount: number;
}): boolean {
  if (!Number.isInteger(targetCount) || targetCount < GOAL_FORM.minTargetCount) return false;
  return countedCount >= targetCount;
}

export function toCreateGoalInput(values: GoalFormValues): CreateReadingGoalInput {
  const name = collapseSpaces(values.name);
  return {
    deadline: values.deadline,
    targetCount: values.targetCount,
    ...(name === "" ? {} : { name }),
  };
}

export function toCreationPreviewQuery({
  deadline,
  today,
}: {
  deadline: string;
  today: string;
}): ReadingGoalCreationPreviewQuery {
  if (!ISO_DAY.pattern.test(deadline) || !isAfterToday({ today, value: deadline })) return {};
  return { deadline };
}

export function toUpdateGoalInput({
  initial,
  values,
}: {
  initial: GoalFormValues;
  values: GoalFormValues;
}): UpdateReadingGoalInput {
  const name = collapseSpaces(values.name);
  return {
    ...(values.deadline === initial.deadline ? {} : { deadline: values.deadline }),
    ...(name === collapseSpaces(initial.name) ? {} : { name: name === "" ? null : name }),
    ...(values.targetCount === initial.targetCount ? {} : { targetCount: values.targetCount }),
  };
}

function isAfterToday({ today, value }: { today: string; value: string }): boolean {
  const deadline = isoDayToDate(value);
  if (deadline === undefined) return false;
  return isAfter(deadline, parseISO(today));
}

function suggestedTargetCount(bookCount: number): number {
  return Math.max(GOAL_FORM.minTargetCount, Math.min(GOAL_FORM.suggestedTargetCount, bookCount));
}
