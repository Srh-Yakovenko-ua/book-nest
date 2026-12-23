import type { CreateLoanInput, Nullable, OwnershipStatus, UpdateLoanInput } from "@app/shared";

import { LOAN_REMINDER_LEAD_DAYS, LOAN_SCHEDULE_MESSAGES } from "@app/shared";
import { isBefore } from "date-fns";

import type { ResolvedLoanContact } from "../../loans/index.js";
import type {
  CreateLoanInfoData,
  LoanChangePatch,
  UpdateActiveLoanData,
} from "../infrastructure/books.repository.js";

import { BadRequestError } from "../../../core/exceptions/errors.js";
import { parseIsoDate } from "../../../core/iso-date.js";
import { buildBookOwnershipFields } from "./book-ownership-fields.js";
import { LOAN_CREATE_RULES } from "./loan-create-rules.js";
import { resolveReminderFields } from "./loan-quick-actions.js";

export type LoanCreateFields = {
  expectedReturnDate?: Nullable<string>;
  loanDate: string;
  note?: Nullable<string>;
  remindToReturn?: boolean;
};

export type LoanTransitionInput = (
  { fields: CreateLoanInput; kind: "create"; loanContact: ResolvedLoanContact } | { kind: "return" }
) & {
  now: Date;
  ownershipStatus: OwnershipStatus;
};

type StoredLoanSchedule = {
  expectedReturnDate: Nullable<Date>;
  loanDate: Nullable<Date>;
  remindBeforeDays: Nullable<number>;
  remindToReturn: boolean;
};

export function buildLoanCreateFields({
  fields,
  loanContact,
}: {
  fields: LoanCreateFields;
  loanContact: ResolvedLoanContact;
}): CreateLoanInfoData {
  const expectedReturnDate = toNullableDate(fields.expectedReturnDate ?? null);

  return {
    contact: loanContact.contact,
    expectedReturnDate,
    loanContactId: loanContact.loanContactId,
    loanDate: parseIsoDate(fields.loanDate),
    note: fields.note ?? null,
    personName: loanContact.personName,
    ...resolveReminderFields({
      expectedReturnDate,
      remindBeforeDays: fields.remindToReturn === true ? LOAN_REMINDER_LEAD_DAYS.default : null,
    }),
  };
}

export function buildLoanEditData({
  existing,
  input,
  loanContact,
}: {
  existing: StoredLoanSchedule;
  input: UpdateLoanInput;
  loanContact: ResolvedLoanContact;
}): UpdateActiveLoanData {
  const data: UpdateActiveLoanData = {};

  if (loanContact.refreshesSnapshot) {
    data.contact = loanContact.contact;
    data.loanContactId = loanContact.loanContactId;
    data.personName = loanContact.personName;
  }
  if (input.note !== undefined) {
    data.note = input.note;
  }
  if (input.loanDate !== undefined) {
    data.loanDate = toNullableDate(input.loanDate);
  }
  if (input.expectedReturnDate !== undefined) {
    data.expectedReturnDate = toNullableDate(input.expectedReturnDate);
  }

  const { expectedReturnDate = existing.expectedReturnDate, loanDate = existing.loanDate } = data;
  if (input.loanDate !== undefined || input.expectedReturnDate !== undefined) {
    assertReturnNotBeforeLoan({ expectedReturnDate, loanDate });
  }
  if (input.remindToReturn === true && expectedReturnDate === null) {
    throw loanScheduleError(LOAN_SCHEDULE_MESSAGES.reminderNeedsReturnDate);
  }
  if (input.remindToReturn === undefined && input.expectedReturnDate === undefined) {
    return data;
  }

  return {
    ...data,
    ...resolveReminderFields({
      expectedReturnDate,
      remindBeforeDays: resolveRemindBeforeDays({
        existing,
        remindToReturn: input.remindToReturn ?? existing.remindToReturn,
      }),
    }),
  };
}

export function computeLoanChange(input: LoanTransitionInput): LoanChangePatch {
  switch (input.kind) {
    case "create": {
      const type = LOAN_CREATE_RULES[input.fields.direction].loanType;
      return {
        book: buildBookOwnershipFields({
          current: input.ownershipStatus,
          next: type,
          now: input.now,
        }),
        kind: "create",
        loan: {
          ...buildLoanCreateFields({ fields: input.fields, loanContact: input.loanContact }),
          type,
        },
      };
    }
    case "return":
      return {
        book: {
          ownershipStatus: input.ownershipStatus === "borrowed_from_someone" ? "none" : "owned",
        },
        kind: "return",
        returnedAt: input.now,
      };
    default: {
      const _exhaustiveCheck: never = input;
      return _exhaustiveCheck;
    }
  }
}

function assertReturnNotBeforeLoan({
  expectedReturnDate,
  loanDate,
}: {
  expectedReturnDate: Nullable<Date>;
  loanDate: Nullable<Date>;
}): void {
  if (expectedReturnDate === null || loanDate === null) {
    return;
  }
  if (isBefore(expectedReturnDate, loanDate)) {
    throw loanScheduleError(LOAN_SCHEDULE_MESSAGES.returnBeforeLoan);
  }
}

function loanScheduleError(message: string): BadRequestError {
  return new BadRequestError(message, { fields: [{ field: "expectedReturnDate", message }] });
}

function resolveRemindBeforeDays({
  existing,
  remindToReturn,
}: {
  existing: StoredLoanSchedule;
  remindToReturn: boolean;
}): Nullable<number> {
  return remindToReturn ? (existing.remindBeforeDays ?? LOAN_REMINDER_LEAD_DAYS.default) : null;
}

function toNullableDate(value: Nullable<string>): Nullable<Date> {
  return value === null ? null : parseIsoDate(value);
}
