import type { CreateLoanContactInput, UpdateLoanContactInput } from "@app/shared";

import { CreateLoanContactInputSchema } from "@app/shared";
import { z } from "zod";

import { emptyToNull } from "@/lib/empty-to-null";

const CONTACT_FIELDS = CreateLoanContactInputSchema.shape;

export type LoanContactFormMessages = {
  contactInvalid: string;
  nameInvalid: string;
};

export type LoanContactFormValues = {
  contact: string;
  name: string;
};

export function buildLoanContactFormSchema(messages: LoanContactFormMessages) {
  return z.object({
    contact: z
      .string()
      .refine(
        (value) => value.trim() === "" || CONTACT_FIELDS.contact.safeParse(value).success,
        messages.contactInvalid,
      ),
    name: z.string().refine((value) => CONTACT_FIELDS.name.safeParse(value).success, {
      message: messages.nameInvalid,
    }),
  });
}

export function toLoanContactPatch({
  baseline,
  current,
}: {
  baseline: LoanContactFormValues;
  current: LoanContactFormValues;
}): null | UpdateLoanContactInput {
  const saved = toLoanContactPayload(baseline);
  const next = toLoanContactPayload(current);
  const patch: UpdateLoanContactInput = {
    ...(next.contact === saved.contact ? {} : { contact: next.contact }),
    ...(next.name === saved.name ? {} : { name: next.name }),
  };
  return Object.keys(patch).length === 0 ? null : patch;
}

export function toLoanContactPayload(values: LoanContactFormValues): CreateLoanContactInput {
  return { contact: emptyToNull(values.contact), name: values.name.trim() };
}
