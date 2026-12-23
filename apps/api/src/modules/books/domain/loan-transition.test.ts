import type { CreateLoanInput, UpdateLoanInput } from "@app/shared";

import { LOAN_REMINDER_LEAD_DAYS } from "@app/shared";
import { describe, expect, it } from "vitest";

import type { ResolvedLoanContact } from "../../loans/index.js";

import { BadRequestError } from "../../../core/exceptions/errors.js";
import { buildLoanEditData, computeLoanChange } from "./loan-transition.js";

const LOAN_DATE = "2026-01-20";
const PARSED_LOAN_DATE = new Date("2026-01-20T00:00:00.000Z");
const RETURN_DATE = "2026-03-01";
const PARSED_RETURN_DATE = new Date("2026-03-01T00:00:00.000Z");
const RETURNED_AT = new Date("2026-02-10T09:30:00.000Z");
const NOW = new Date("2026-01-20T08:00:00.000Z");

const LOAN_CONTACT: ResolvedLoanContact = {
  contact: null,
  loanContactId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  personName: "Olha",
  refreshesSnapshot: true,
};

type StoredSchedule = Parameters<typeof buildLoanEditData>[0]["existing"];

const STORED_SCHEDULE: StoredSchedule = {
  expectedReturnDate: PARSED_RETURN_DATE,
  loanDate: PARSED_LOAN_DATE,
  remindBeforeDays: 7,
  remindToReturn: true,
};

function editData(input: UpdateLoanInput, stored: Partial<StoredSchedule> = {}) {
  return buildLoanEditData({
    existing: { ...STORED_SCHEDULE, ...stored },
    input,
    loanContact: { ...LOAN_CONTACT, refreshesSnapshot: false },
  });
}

describe("buildLoanEditData", () => {
  it.each([{ note: "hardcover copy" }, { note: "" }, { note: null }])(
    "writes nothing but the note when only the note is sent: $note",
    (input) => {
      expect(editData(input)).toStrictEqual(input);
    },
  );

  it("writes the person snapshot when the loan moves to another contact", () => {
    expect(
      buildLoanEditData({
        existing: STORED_SCHEDULE,
        input: { personName: "Olha" },
        loanContact: LOAN_CONTACT,
      }),
    ).toStrictEqual({
      contact: null,
      loanContactId: LOAN_CONTACT.loanContactId,
      personName: "Olha",
    });
  });

  it("keeps the stored reminder lead time when only the return date moves", () => {
    expect(editData({ expectedReturnDate: "2026-04-01" })).toStrictEqual({
      expectedReturnDate: new Date("2026-04-01T00:00:00.000Z"),
      remindBeforeDays: 7,
      remindToReturn: true,
    });
  });

  it("keeps a switched off reminder off when only the return date moves", () => {
    expect(
      editData(
        { expectedReturnDate: "2026-04-01" },
        { remindBeforeDays: null, remindToReturn: false },
      ),
    ).toMatchObject({ remindBeforeDays: null, remindToReturn: false });
  });

  it("switches the reminder off together with a cleared return date", () => {
    expect(editData({ expectedReturnDate: null })).toStrictEqual({
      expectedReturnDate: null,
      remindBeforeDays: null,
      remindToReturn: false,
    });
  });

  it("switches the reminder off on an explicit false without touching the return date", () => {
    expect(editData({ remindToReturn: false })).toStrictEqual({
      remindBeforeDays: null,
      remindToReturn: false,
    });
  });

  it("switches the reminder on against the stored return date", () => {
    expect(
      editData({ remindToReturn: true }, { remindBeforeDays: null, remindToReturn: false }),
    ).toStrictEqual({
      remindBeforeDays: LOAN_REMINDER_LEAD_DAYS.default,
      remindToReturn: true,
    });
  });

  it("rejects a reminder when neither the edit nor the loan has a return date", () => {
    expect(() => editData({ remindToReturn: true }, { expectedReturnDate: null })).toThrow(
      BadRequestError,
    );
  });

  it("rejects a return date before the stored loan date", () => {
    expect(() => editData({ expectedReturnDate: "2026-01-19" })).toThrow(BadRequestError);
  });

  it("rejects a loan date after the stored return date", () => {
    expect(() => editData({ loanDate: "2026-03-02" })).toThrow(BadRequestError);
  });

  it("clears the loan date without touching the return date", () => {
    expect(editData({ loanDate: null })).toStrictEqual({ loanDate: null });
  });
});

describe("computeLoanChange create direction mapping", () => {
  it("maps a borrowed loan to the borrowed_from_someone ownership status and type", () => {
    const patch = computeLoanChange({
      fields: { direction: "borrowed", loanDate: LOAN_DATE, personName: "Olha" },
      kind: "create",
      loanContact: LOAN_CONTACT,
      now: NOW,
      ownershipStatus: "none",
    });

    expect(patch.book).toEqual({ ownershipStatus: "borrowed_from_someone" });
    expect(patch.kind === "create" ? patch.loan.type : null).toBe("borrowed_from_someone");
  });

  it("maps a lent loan to the lent_to_someone ownership status and type", () => {
    const patch = computeLoanChange({
      fields: { direction: "lent", loanDate: LOAN_DATE, personName: "Olha" },
      kind: "create",
      loanContact: LOAN_CONTACT,
      now: NOW,
      ownershipStatus: "owned",
    });

    expect(patch.book).toEqual({ ownershipStatus: "lent_to_someone" });
    expect(patch.kind === "create" ? patch.loan.type : null).toBe("lent_to_someone");
  });

  it("clears the wishlist date when a wishlist book is borrowed instead of bought", () => {
    const patch = computeLoanChange({
      fields: { direction: "borrowed", loanDate: LOAN_DATE, personName: "Olha" },
      kind: "create",
      loanContact: LOAN_CONTACT,
      now: NOW,
      ownershipStatus: "want_to_buy",
    });

    expect(patch.book).toEqual({
      ownershipStatus: "borrowed_from_someone",
      wishlistAddedAt: null,
    });
  });
});

describe("computeLoanChange create loan info", () => {
  it("overwrites the full loan row with defaults when only the required fields are given", () => {
    const patch = computeLoanChange({
      fields: { direction: "borrowed", loanDate: LOAN_DATE, personName: "Olha" },
      kind: "create",
      loanContact: LOAN_CONTACT,
      now: NOW,
      ownershipStatus: "none",
    });

    expect(patch.kind === "create" ? patch.loan : null).toEqual({
      contact: null,
      expectedReturnDate: null,
      loanContactId: LOAN_CONTACT.loanContactId,
      loanDate: PARSED_LOAN_DATE,
      note: null,
      personName: "Olha",
      remindBeforeDays: null,
      remindToReturn: false,
      type: "borrowed_from_someone",
    });
  });

  it("carries every provided loan field into the row", () => {
    const fields: CreateLoanInput = {
      direction: "lent",
      expectedReturnDate: RETURN_DATE,
      loanDate: LOAN_DATE,
      note: "hardcover copy",
      personName: "Olha",
      remindToReturn: true,
    };

    const patch = computeLoanChange({
      fields,
      kind: "create",
      loanContact: { ...LOAN_CONTACT, contact: "olha@example.com" },
      now: NOW,
      ownershipStatus: "owned",
    });

    expect(patch.kind === "create" ? patch.loan : null).toEqual({
      contact: "olha@example.com",
      expectedReturnDate: PARSED_RETURN_DATE,
      loanContactId: LOAN_CONTACT.loanContactId,
      loanDate: PARSED_LOAN_DATE,
      note: "hardcover copy",
      personName: "Olha",
      remindBeforeDays: LOAN_REMINDER_LEAD_DAYS.default,
      remindToReturn: true,
      type: "lent_to_someone",
    });
  });

  it("uses the provided loan date verbatim", () => {
    const patch = computeLoanChange({
      fields: { direction: "borrowed", loanDate: LOAN_DATE, personName: "Olha" },
      kind: "create",
      loanContact: LOAN_CONTACT,
      now: NOW,
      ownershipStatus: "none",
    });

    expect(patch.kind === "create" ? patch.loan.loanDate : null).toEqual(PARSED_LOAN_DATE);
  });

  it("keeps an explicit null expected return date as null", () => {
    const patch = computeLoanChange({
      fields: {
        direction: "borrowed",
        expectedReturnDate: null,
        loanDate: LOAN_DATE,
        personName: "Olha",
      },
      kind: "create",
      loanContact: LOAN_CONTACT,
      now: NOW,
      ownershipStatus: "none",
    });

    expect(patch.kind === "create" ? patch.loan.expectedReturnDate : "unexpected").toBeNull();
  });
});

describe("computeLoanChange return", () => {
  it("returns a borrowed book to the none ownership status and marks the loan returned", () => {
    const patch = computeLoanChange({
      kind: "return",
      now: RETURNED_AT,
      ownershipStatus: "borrowed_from_someone",
    });

    expect(patch).toEqual({
      book: { ownershipStatus: "none" },
      kind: "return",
      returnedAt: RETURNED_AT,
    });
  });

  it("returns a lent book to the owned ownership status and marks the loan returned", () => {
    const patch = computeLoanChange({
      kind: "return",
      now: RETURNED_AT,
      ownershipStatus: "lent_to_someone",
    });

    expect(patch).toEqual({
      book: { ownershipStatus: "owned" },
      kind: "return",
      returnedAt: RETURNED_AT,
    });
  });
});
