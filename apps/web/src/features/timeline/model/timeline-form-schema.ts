import type { CreateTimelineInput, Nullable, UpdateTimelineInput } from "@app/shared";

import { TIMELINE_INPUT_LIMITS, TimelineColorKeySchema } from "@app/shared";
import { z } from "zod";

export type TimelineFormMessages = {
  descriptionTooLong: string;
  nameEmpty: string;
  nameTooLong: string;
};

export type TimelineFormValues = z.infer<ReturnType<typeof buildTimelineFormSchema>>;

export function buildTimelineFormSchema(messages: TimelineFormMessages) {
  return z.object({
    colorKey: TimelineColorKeySchema,
    description: z
      .string()
      .trim()
      .max(TIMELINE_INPUT_LIMITS.descriptionMax, { error: messages.descriptionTooLong }),
    name: z
      .string()
      .trim()
      .min(1, { error: messages.nameEmpty })
      .max(TIMELINE_INPUT_LIMITS.nameMax, { error: messages.nameTooLong }),
  });
}

export function timelineFormPatch({
  baseline,
  current,
}: {
  baseline: TimelineFormValues;
  current: TimelineFormValues;
}): Nullable<UpdateTimelineInput> {
  const saved = timelineFormValuesToInput(baseline);
  const next = timelineFormValuesToInput(current);
  const patch: UpdateTimelineInput = {
    ...(next.colorKey === saved.colorKey ? {} : { colorKey: next.colorKey }),
    ...(next.description === saved.description ? {} : { description: next.description }),
    ...(next.name === saved.name ? {} : { name: next.name }),
  };
  return Object.keys(patch).length === 0 ? null : patch;
}

export function timelineFormValuesToInput(values: TimelineFormValues): CreateTimelineInput {
  const description = values.description.trim();

  return {
    colorKey: values.colorKey,
    description: description.length > 0 ? description : null,
    name: values.name.trim(),
  };
}
