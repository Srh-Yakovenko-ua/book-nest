import type { TagCatalogListItem, UpdateTagInput } from "@app/shared";

import {
  collapseSpaces,
  TAG_DESCRIPTION_MAX,
  TAG_NAME_ALLOWED_CHARS,
  TAG_NAME_MAX,
  TAG_NAME_MIN,
  TagColorSchema,
  TagDescriptionSchema,
  TagTypeSchema,
} from "@app/shared";
import { z } from "zod";

import { HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";

export type TagFormMessages = {
  descriptionHtml: string;
  descriptionTooLong: string;
  nameInvalidChars: string;
  nameRequired: string;
  nameTooLong: string;
  nameTooShort: string;
};

export type TagFormValues = z.output<ReturnType<typeof createTagFormSchema>>;

export function createTagFormSchema(messages: TagFormMessages) {
  return z.object({
    color: TagColorSchema,
    description: z
      .string()
      .trim()
      .pipe(z.string().max(TAG_DESCRIPTION_MAX, messages.descriptionTooLong))
      .pipe(
        z
          .string()
          .refine(
            (value) => TagDescriptionSchema.safeParse(value).success,
            messages.descriptionHtml,
          ),
      ),
    name: z
      .string()
      .transform(collapseSpaces)
      .pipe(
        z
          .string()
          .min(1, messages.nameRequired)
          .min(TAG_NAME_MIN, messages.nameTooShort)
          .max(TAG_NAME_MAX, messages.nameTooLong)
          .regex(TAG_NAME_ALLOWED_CHARS, messages.nameInvalidChars),
      ),
    type: TagTypeSchema,
  });
}

export function isDuplicateTagNameError(error: unknown): boolean {
  return isApiErrorStatus(error, HTTP_STATUS.conflict);
}

export function isTagFormChanged({
  baseline,
  current,
}: {
  baseline: TagFormValues;
  current: TagFormValues;
}): boolean {
  return (
    baseline.color !== current.color ||
    baseline.type !== current.type ||
    baseline.description.trim() !== current.description.trim() ||
    collapseSpaces(baseline.name) !== collapseSpaces(current.name)
  );
}

export function toTagUpdatePatch(
  values: TagFormValues,
  original: Pick<TagCatalogListItem, "color" | "description" | "name" | "type">,
): UpdateTagInput {
  const description = values.description === "" ? null : values.description;

  return {
    ...(values.name === original.name ? {} : { name: values.name }),
    ...(values.type === original.type ? {} : { type: values.type }),
    ...(values.color === original.color ? {} : { color: values.color }),
    ...(description === original.description ? {} : { description }),
  };
}
