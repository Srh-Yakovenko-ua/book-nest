import type { NewListInput, UpdateListInput } from "@app/shared";

import { ListDescriptionSchema, ListNameSchema } from "@app/shared";
import { z } from "zod";

import { emptyToNull } from "@/lib/empty-to-null";

export const ListFormSchema = z.object({
  description: ListDescriptionSchema,
  name: ListNameSchema,
});

export type ListFormInput = z.input<typeof ListFormSchema>;

export type ListFormValues = z.output<typeof ListFormSchema>;

export const EMPTY_LIST_FORM: ListFormInput = { description: "", name: "" };

export function listFormDefaults({
  description,
  name,
}: {
  description?: null | string;
  name: string;
}): ListFormInput {
  return { description: description ?? "", name };
}

export function listFormPatch({
  baseline,
  current,
}: {
  baseline: ListFormInput;
  current: ListFormInput;
}): null | UpdateListInput {
  const saved = canonicalListForm(baseline);
  const next = canonicalListForm(current);
  const patch: UpdateListInput = {
    ...(next.description === saved.description
      ? {}
      : { description: emptyToNull(next.description) }),
    ...(next.name === saved.name ? {} : { name: next.name }),
  };
  return Object.keys(patch).length === 0 ? null : patch;
}

export function toNewListInput({ description, name }: ListFormValues): NewListInput {
  return description === "" ? { name } : { description, name };
}

function canonicalListForm(values: ListFormInput): ListFormInput {
  const description = ListDescriptionSchema.safeParse(values.description);
  const name = ListNameSchema.safeParse(values.name);
  return {
    description: description.success ? description.data : values.description,
    name: name.success ? name.data : values.name.trim(),
  };
}
