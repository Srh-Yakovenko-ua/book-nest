import type { LoanInfoView, Nullable } from "@app/shared";

import { collapseHorizontalSpaces, LoanNoteSchema } from "@app/shared";
import { isAfter, isBefore, parseISO } from "date-fns";
import { z } from "zod";

import { emptyToNull } from "@/lib/empty-to-null";

export type LoanFormValues = {
  expectedReturnDate: string;
  loanContactId: string;
  loanContactName: string;
  loanDate: string;
  note: string;
  remindToReturn: boolean;
};

type LoanTerms = Pick<
  LoanInfoView,
  "expectedReturnDate" | "loanContactId" | "loanDate" | "note" | "remindToReturn"
>;

const LOAN_TERM_KEYS = [
  "expectedReturnDate",
  "loanContactId",
  "loanDate",
  "note",
  "remindToReturn",
] as const satisfies readonly (keyof LoanTerms)[];

const OptionalDaySchema = z.union([z.literal(""), z.iso.date()]);

export function buildLoanFormSchema({
  isLoanDateRequired,
  today,
}: {
  isLoanDateRequired: boolean;
  today: string;
}) {
  return z
    .object({
      expectedReturnDate: OptionalDaySchema,
      loanContactId: z.string().min(1),
      loanContactName: z.string(),
      loanDate: OptionalDaySchema.refine((value) => value !== "" || !isLoanDateRequired).refine(
        (value) => value === "" || !isAfter(parseISO(value), parseISO(today)),
      ),
      note: LoanNoteSchema,
      remindToReturn: z.boolean(),
    })
    .refine(
      ({ expectedReturnDate, loanDate }) =>
        expectedReturnDate === "" ||
        loanDate === "" ||
        !isBefore(parseISO(expectedReturnDate), parseISO(loanDate)),
      { path: ["expectedReturnDate"] },
    )
    .refine(
      ({ expectedReturnDate, remindToReturn }) => !remindToReturn || expectedReturnDate !== "",
      { path: ["expectedReturnDate"] },
    );
}

export function carriesLoanTerms({
  loan,
  terms,
}: {
  loan: Nullable<LoanTerms>;
  terms: Partial<LoanTerms>;
}): boolean {
  if (loan === null) return false;
  return LOAN_TERM_KEYS.every((key) => terms[key] === undefined || terms[key] === loan[key]);
}

export function newLoanValues({
  contact,
  today,
}: {
  contact: Nullable<{ id: string; name: string }>;
  today: string;
}): LoanFormValues {
  return {
    expectedReturnDate: "",
    loanContactId: contact?.id ?? "",
    loanContactName: contact?.name ?? "",
    loanDate: today,
    note: "",
    remindToReturn: false,
  };
}

export function storedLoanValues(loan: LoanTerms & { personName: string }): LoanFormValues {
  return {
    expectedReturnDate: loan.expectedReturnDate ?? "",
    loanContactId: loan.loanContactId,
    loanContactName: loan.personName,
    loanDate: loan.loanDate ?? "",
    note: loan.note ?? "",
    remindToReturn: loan.remindToReturn,
  };
}

export function toLoanPatch({
  baseline,
  current,
}: {
  baseline: LoanFormValues;
  current: LoanFormValues;
}): Nullable<Partial<LoanTerms>> {
  const saved = toLoanTerms(baseline);
  const next = toLoanTerms(current);
  const patch: Partial<LoanTerms> = {
    ...(next.expectedReturnDate === saved.expectedReturnDate
      ? {}
      : { expectedReturnDate: next.expectedReturnDate }),
    ...(next.loanContactId === saved.loanContactId ? {} : { loanContactId: next.loanContactId }),
    ...(next.loanDate === saved.loanDate ? {} : { loanDate: next.loanDate }),
    ...(next.note === saved.note ? {} : { note: next.note }),
    ...(next.remindToReturn === saved.remindToReturn
      ? {}
      : { remindToReturn: next.remindToReturn }),
  };
  return Object.keys(patch).length === 0 ? null : patch;
}

export function toLoanTerms(values: LoanFormValues): LoanTerms {
  return {
    expectedReturnDate: emptyToNull(values.expectedReturnDate),
    loanContactId: values.loanContactId,
    loanDate: emptyToNull(values.loanDate),
    note: emptyToNull(collapseHorizontalSpaces(values.note)),
    remindToReturn: values.remindToReturn,
  };
}
