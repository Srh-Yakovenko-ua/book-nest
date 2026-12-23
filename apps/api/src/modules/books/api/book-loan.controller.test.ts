import type { Nullable } from "@app/shared";
import type { INestApplication } from "@nestjs/common";

import { LOAN_ERROR_CODES } from "@app/shared";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthTestContext } from "../../../test/auth-test-context.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { addDaysToIsoDate } from "../../../core/iso-date.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { registerReaderInTimezone } from "../../../test/user-timezone.js";
import { defaultUserToday } from "../../../test/user-today.js";
import { AuthModule } from "../../auth/auth.module.js";
import { ListsModule } from "../../lists/lists.module.js";
import { LoansModule } from "../../loans/index.js";
import { BooksModule } from "../books.module.js";

const MISSING_UUID = "00000000-0000-4000-8000-000000000000";
const TODAY = defaultUserToday();
const FUTURE_DATE = addDaysToIsoDate(TODAY, 365);

let context: AuthTestContext;
let app: INestApplication;
let prisma: PrismaService;

beforeAll(async () => {
  context = await createAuthTestContext([AuthModule, BooksModule, ListsModule, LoansModule]);
  app = context.app;
  prisma = app.get(PrismaService);
});

beforeEach(() => {
  context.reset();
});

afterEach(async () => {
  await truncateAllTables(app);
});

afterAll(async () => {
  await context.close();
});

function createBook(accessToken: string, body: Record<string, unknown>): request.Test {
  return request(app.getHttpServer())
    .post("/api/books")
    .set("Authorization", `Bearer ${accessToken}`)
    .send(body);
}

function createLoan(accessToken: string, id: string, body: Record<string, unknown>): request.Test {
  return request(app.getHttpServer())
    .post(`/api/books/${id}/loan`)
    .set("Authorization", `Bearer ${accessToken}`)
    .send(body);
}

function editLoan(accessToken: string, id: string, body: Record<string, unknown>): request.Test {
  return request(app.getHttpServer())
    .patch(`/api/books/${id}/loan`)
    .set("Authorization", `Bearer ${accessToken}`)
    .send(body);
}

function returnLoan(accessToken: string, id: string): request.Test {
  return request(app.getHttpServer())
    .post(`/api/books/${id}/loan/return`)
    .set("Authorization", `Bearer ${accessToken}`);
}

describe("POST /api/books/:id/loan authorization", () => {
  it("returns 401 without an Authorization header", async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/books/${MISSING_UUID}/loan`)
      .send({ direction: "borrowed", personName: "Olha" });

    expect(res.status).toBe(401);
  });

  it("returns 400 for a malformed book id", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();

    const res = await createLoan(accessToken, "not-a-uuid", {
      direction: "borrowed",
      personName: "Olha",
    });

    expect(res.status).toBe(400);
  });

  it("returns 404 for a book that does not exist", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();

    const res = await createLoan(accessToken, MISSING_UUID, {
      direction: "borrowed",
      loanDate: TODAY,
      personName: "Olha",
    });

    expect(res.status).toBe(404);
    expect(res.body.code).toBe(LOAN_ERROR_CODES.bookNotFound);
  });

  it("returns 404 when the book belongs to another user", async () => {
    const owner = await context.registerVerifyAndLogin();
    const created = await createBook(owner.accessToken, {
      authors: [{ name: "Frank Herbert" }],
      title: "Dune",
    });
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });

    const res = await createLoan(stranger.accessToken, created.body.id, {
      direction: "borrowed",
      loanDate: TODAY,
      personName: "Olha",
    });

    expect(res.status).toBe(404);
  });
});

describe("POST /api/books/:id/loan validation", () => {
  it("returns 400 when the person name is empty", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      title: "Dune",
    });

    const res = await createLoan(accessToken, created.body.id, {
      direction: "borrowed",
      loanDate: TODAY,
      personName: "",
    });

    expect(res.status).toBe(400);
    expect(res.body.errorsMessages).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "personName" })]),
    );
  });

  it("accepts a single-character person name", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      title: "Dune",
    });

    const res = await createLoan(accessToken, created.body.id, {
      direction: "borrowed",
      loanDate: TODAY,
      personName: "A",
    });

    expect(res.status).toBe(200);
    expect(res.body.loanInfo.personName).toBe("A");
  });

  it("returns 400 when the loan date is missing", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      title: "Dune",
    });

    const res = await createLoan(accessToken, created.body.id, {
      direction: "borrowed",
      personName: "Olha",
    });

    expect(res.status).toBe(400);
    expect(res.body.errorsMessages).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "loanDate" })]),
    );
  });

  it("returns 400 when a reminder is requested without an expected return date", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      title: "Dune",
    });

    const res = await createLoan(accessToken, created.body.id, {
      direction: "borrowed",
      loanDate: TODAY,
      personName: "Olha",
      remindToReturn: true,
    });

    expect(res.status).toBe(400);
    expect(res.body.errorsMessages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: "expectedReturnDate",
          message: "Select a return date for the reminder",
        }),
      ]),
    );
  });

  it("returns 400 when the expected return date is before the loan date", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      title: "Dune",
    });

    const res = await createLoan(accessToken, created.body.id, {
      direction: "borrowed",
      expectedReturnDate: "2026-01-01",
      loanDate: "2026-02-01",
      personName: "Olha",
    });

    expect(res.status).toBe(400);
    expect(res.body.errorsMessages).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "expectedReturnDate" })]),
    );
  });

  it("returns 400 when the loan date is in the future", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      title: "Dune",
    });

    const res = await createLoan(accessToken, created.body.id, {
      direction: "borrowed",
      loanDate: FUTURE_DATE,
      personName: "Olha",
    });

    expect(res.status).toBe(400);
    expect(res.body.errorsMessages).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "loanDate" })]),
    );
  });
});

describe("POST /api/books/:id/loan preconditions", () => {
  it("returns 409 when borrowing a book that is neither none nor want_to_buy", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      ownershipStatus: "owned",
      title: "Dune",
    });

    const res = await createLoan(accessToken, created.body.id, {
      direction: "borrowed",
      loanDate: TODAY,
      personName: "Olha",
    });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe(LOAN_ERROR_CODES.borrowRequiresFreeBook);
  });

  it("borrows a book that is currently marked want_to_buy", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      ownershipStatus: "want_to_buy",
      title: "Dune",
    });

    const res = await createLoan(accessToken, created.body.id, {
      direction: "borrowed",
      loanDate: TODAY,
      personName: "Olha",
    });

    expect(res.status).toBe(200);
    expect(res.body.ownershipStatus).toBe("borrowed_from_someone");
  });

  it("returns 409 when lending a book that is not owned", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      title: "Dune",
    });

    const res = await createLoan(accessToken, created.body.id, {
      direction: "lent",
      loanDate: TODAY,
      personName: "Olha",
    });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe(LOAN_ERROR_CODES.lendRequiresOwned);
  });
});

describe("POST /api/books/:id/loan side effects", () => {
  it("borrows a book with no ownership and records the provided loan date", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      title: "Dune",
    });

    const res = await createLoan(accessToken, created.body.id, {
      direction: "borrowed",
      loanDate: TODAY,
      personName: "Olha",
    });

    expect(res.status).toBe(200);
    expect(res.body.ownershipStatus).toBe("borrowed_from_someone");
    expect(res.body.loanInfo).toMatchObject({ loanDate: TODAY, personName: "Olha" });
  });

  it("fills the omitted loan fields with defaults so no stale data can linger", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      title: "Dune",
    });

    const res = await createLoan(accessToken, created.body.id, {
      direction: "borrowed",
      loanDate: TODAY,
      personName: "Olha",
    });

    expect(res.status).toBe(200);
    expect(res.body.loanInfo).toMatchObject({
      contact: null,
      expectedReturnDate: null,
      loanType: "borrowed_from_someone",
      loanUiStatus: "no_return_date",
      note: null,
      personName: "Olha",
      remindToReturn: false,
    });
  });

  it("lends an owned book and records every provided loan field", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      ownershipStatus: "owned",
      title: "Dune",
    });

    const res = await createLoan(accessToken, created.body.id, {
      direction: "lent",
      expectedReturnDate: "2026-03-01",
      loanDate: "2026-01-20",
      note: "hardcover copy",
      personName: "Olha",
      remindToReturn: true,
    });

    expect(res.status).toBe(200);
    expect(res.body.ownershipStatus).toBe("lent_to_someone");
    expect(res.body.loanInfo).toMatchObject({
      expectedReturnDate: "2026-03-01",
      loanDate: "2026-01-20",
      loanType: "lent_to_someone",
      note: "hardcover copy",
      personName: "Olha",
      remindToReturn: true,
    });
  });

  it("does not carry stale fields from a previous loan into a new one", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      ownershipStatus: "owned",
      title: "Dune",
    });
    await createLoan(accessToken, created.body.id, {
      direction: "lent",
      loanDate: TODAY,
      note: "first loan",
      personName: "Olha",
    });
    await returnLoan(accessToken, created.body.id);

    const res = await createLoan(accessToken, created.body.id, {
      direction: "lent",
      loanDate: TODAY,
      personName: "Max",
    });

    expect(res.status).toBe(200);
    expect(res.body.loanInfo).toMatchObject({
      contact: null,
      note: null,
      personName: "Max",
    });
  });
});

describe("POST /api/books/:id/loan/return", () => {
  it("returns 401 without an Authorization header", async () => {
    const res = await request(app.getHttpServer()).post(`/api/books/${MISSING_UUID}/loan/return`);

    expect(res.status).toBe(401);
  });

  it("returns a borrowed book to the none state and marks the loan returned", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      loanInfo: { personName: "Olha" },
      ownershipStatus: "borrowed_from_someone",
      title: "Dune",
    });

    const res = await returnLoan(accessToken, created.body.id);

    expect(res.status).toBe(200);
    expect(res.body.ownershipStatus).toBe("none");
    expect(res.body.loanInfo).toBeNull();
    const rows = await prisma.bookLoan.findMany({ where: { bookId: created.body.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.status).toBe("returned");
    expect(rows[0]?.returnedAt).not.toBeNull();
  });

  it("returns a lent book to the owned state and clears the loan row", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      loanInfo: { personName: "Olha" },
      ownershipStatus: "lent_to_someone",
      title: "Dune",
    });

    const res = await returnLoan(accessToken, created.body.id);

    expect(res.status).toBe(200);
    expect(res.body.ownershipStatus).toBe("owned");
    expect(res.body.loanInfo).toBeNull();
  });

  it("returns 409 when the book is neither borrowed nor lent", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      ownershipStatus: "owned",
      title: "Dune",
    });

    const res = await returnLoan(accessToken, created.body.id);

    expect(res.status).toBe(409);
    expect(res.body.message).toBe("Book must be borrowed or lent to be returned");
    expect(res.body.code).toBe(LOAN_ERROR_CODES.returnRequiresLoan);
  });

  it("leaves reading status and favorite untouched when returning a loan", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      isFavorite: true,
      loanInfo: { personName: "Olha" },
      ownershipStatus: "borrowed_from_someone",
      readingStatus: "reading",
      title: "Dune",
    });

    const res = await returnLoan(accessToken, created.body.id);

    expect(res.status).toBe(200);
    expect(res.body.readingStatus).toBe("reading");
    expect(res.body.isFavorite).toBe(true);
  });
});

describe("PATCH /api/books/:id/loan", () => {
  it("returns 401 without an Authorization header", async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/books/${MISSING_UUID}/loan`)
      .send({ personName: "Olha" });

    expect(res.status).toBe(401);
  });

  it("returns 400 for a malformed book id", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();

    const res = await editLoan(accessToken, "not-a-uuid", { personName: "Olha" });

    expect(res.status).toBe(400);
  });

  it("returns 404 when the book does not exist", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();

    const res = await editLoan(accessToken, MISSING_UUID, { personName: "Olha" });

    expect(res.status).toBe(404);
  });

  it("returns 404 when the book has no active loan", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      ownershipStatus: "owned",
      title: "Dune",
    });

    const res = await editLoan(accessToken, created.body.id, { personName: "Olha" });

    expect(res.status).toBe(404);
    expect(res.body.message).toBe("Loan not found");
    expect(res.body.code).toBe(LOAN_ERROR_CODES.loanNotFound);
  });

  it("returns 404 when the book belongs to another user", async () => {
    const owner = await context.registerVerifyAndLogin();
    const created = await createBook(owner.accessToken, {
      authors: [{ name: "Frank Herbert" }],
      loanInfo: { personName: "Olha" },
      ownershipStatus: "borrowed_from_someone",
      title: "Dune",
    });
    const intruder = await context.registerVerifyAndLogin();

    const res = await editLoan(intruder.accessToken, created.body.id, { personName: "Ivan" });

    expect(res.status).toBe(404);
  });

  it("updates the active loan fields and keeps the loan active", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      loanInfo: { loanDate: TODAY, personName: "Olha" },
      ownershipStatus: "borrowed_from_someone",
      title: "Dune",
    });

    const res = await editLoan(accessToken, created.body.id, {
      expectedReturnDate: TODAY,
      note: "hardcover copy",
      personName: "Olha K.",
      remindToReturn: true,
    });

    expect(res.status).toBe(200);
    expect(res.body.loanInfo).toMatchObject({
      expectedReturnDate: TODAY,
      note: "hardcover copy",
      personName: "Olha K.",
      remindToReturn: true,
    });
    const rows = await prisma.bookLoan.findMany({ where: { bookId: created.body.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.status).toBe("active");
    expect(rows[0]?.type).toBe("borrowed_from_someone");
    expect(rows[0]?.personName).toBe("Olha K.");
  });

  it("preserves the loan date when it is omitted from the payload", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      loanInfo: { loanDate: TODAY, personName: "Olha" },
      ownershipStatus: "borrowed_from_someone",
      title: "Dune",
    });

    const res = await editLoan(accessToken, created.body.id, { personName: "Olha K." });

    expect(res.status).toBe(200);
    expect(res.body.loanInfo.loanDate).toBe(TODAY);
  });

  it("keeps the person when the edit does not name one", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      loanInfo: { personName: "Olha" },
      ownershipStatus: "borrowed_from_someone",
      title: "Dune",
    });

    const res = await editLoan(accessToken, created.body.id, { note: "no name" });

    expect(res.status).toBe(200);
    expect(res.body.loanInfo).toMatchObject({ note: "no name", personName: "Olha" });
  });

  it("returns 400 when the body changes nothing", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      loanInfo: { personName: "Olha" },
      ownershipStatus: "borrowed_from_someone",
      title: "Dune",
    });

    const res = await editLoan(accessToken, created.body.id, {});

    expect(res.status).toBe(400);
  });

  it("returns 400 when a lone return date falls before the stored loan date", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      loanInfo: { loanDate: TODAY, personName: "Olha" },
      ownershipStatus: "borrowed_from_someone",
      title: "Dune",
    });

    const res = await editLoan(accessToken, created.body.id, {
      expectedReturnDate: addDaysToIsoDate(TODAY, -1),
    });

    expect(res.status).toBe(400);
    expect(res.body.errorsMessages).toEqual([
      expect.objectContaining({ field: "expectedReturnDate" }),
    ]);
  });

  it("returns 400 when the return date is before the loan date", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      loanInfo: { personName: "Olha" },
      ownershipStatus: "borrowed_from_someone",
      title: "Dune",
    });

    const res = await editLoan(accessToken, created.body.id, {
      expectedReturnDate: "2020-01-01",
      loanDate: TODAY,
      personName: "Olha",
    });

    expect(res.status).toBe(400);
  });

  it("returns 400 when a reminder is requested without a return date", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      loanInfo: { personName: "Olha" },
      ownershipStatus: "borrowed_from_someone",
      title: "Dune",
    });

    const res = await editLoan(accessToken, created.body.id, {
      personName: "Olha",
      remindToReturn: true,
    });

    expect(res.status).toBe(400);
  });

  it("returns 400 when the loan date is in the future", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      loanInfo: { personName: "Olha" },
      ownershipStatus: "borrowed_from_someone",
      title: "Dune",
    });

    const res = await editLoan(accessToken, created.body.id, {
      loanDate: FUTURE_DATE,
      personName: "Olha",
    });

    expect(res.status).toBe(400);
  });

  it("accepts a loan note up to 500 characters", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      loanInfo: { personName: "Olha" },
      ownershipStatus: "borrowed_from_someone",
      title: "Dune",
    });

    const res = await editLoan(accessToken, created.body.id, {
      note: "a".repeat(500),
      personName: "Olha",
    });

    expect(res.status).toBe(200);
    expect(res.body.loanInfo.note).toBe("a".repeat(500));
  });

  it("returns 400 when the note exceeds 500 characters", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      loanInfo: { personName: "Olha" },
      ownershipStatus: "borrowed_from_someone",
      title: "Dune",
    });

    const res = await editLoan(accessToken, created.body.id, {
      note: "a".repeat(501),
      personName: "Olha",
    });

    expect(res.status).toBe(400);
    expect(res.body.errorsMessages).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "note" })]),
    );
  });

  it("keeps omitted fields so edits from two stale clients both survive", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      ownershipStatus: "owned",
      title: "Dune",
    });
    await createLoan(accessToken, created.body.id, {
      direction: "lent",
      loanDate: TODAY,
      note: "hardcover copy",
      personName: "Olha",
    });

    const scheduled = await editLoan(accessToken, created.body.id, {
      expectedReturnDate: FUTURE_DATE,
      remindToReturn: true,
    });
    const renamed = await editLoan(accessToken, created.body.id, { personName: "Olha K." });

    expect(scheduled.status).toBe(200);
    expect(renamed.status).toBe(200);
    expect(renamed.body.loanInfo).toMatchObject({
      expectedReturnDate: FUTURE_DATE,
      loanDate: TODAY,
      note: "hardcover copy",
      personName: "Olha K.",
      remindToReturn: true,
    });

    const cleared = await editLoan(accessToken, created.body.id, { note: null });

    expect(cleared.status).toBe(200);
    expect(cleared.body.loanInfo).toMatchObject({
      expectedReturnDate: FUTURE_DATE,
      note: null,
      personName: "Olha K.",
      remindToReturn: true,
    });
  });
});

describe("GET /api/books/:id loan badge on the reader's calendar day", () => {
  const KYIV_PAST_MIDNIGHT = Object.freeze({
    dueDate: "2026-11-14",
    instant: new Date("2026-11-14T22:30:00.000Z"),
    loanDate: "2026-11-01",
  });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(KYIV_PAST_MIDNIGHT.instant);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function borrowDueOnNovember14(
    timezone: string,
  ): Promise<{ accessToken: string; bookId: string }> {
    const { accessToken } = await registerReaderInTimezone({ context, timezone });
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      title: "Dune",
    });
    const loan = await createLoan(accessToken, created.body.id, {
      direction: "borrowed",
      expectedReturnDate: KYIV_PAST_MIDNIGHT.dueDate,
      loanDate: KYIV_PAST_MIDNIGHT.loanDate,
      personName: "Olha",
    });
    expect(loan.status).toBe(200);
    return { accessToken, bookId: created.body.id };
  }

  function getBook(accessToken: string, id: string): request.Test {
    return request(app.getHttpServer())
      .get(`/api/books/${id}`)
      .set("Authorization", `Bearer ${accessToken}`);
  }

  function listLoans(accessToken: string): request.Test {
    return request(app.getHttpServer())
      .get("/api/loans")
      .set("Authorization", `Bearer ${accessToken}`);
  }

  it("reports a loan due 2026-11-14 as overdue to a Kyiv reader already on 2026-11-15", async () => {
    const { accessToken, bookId } = await borrowDueOnNovember14("Europe/Kyiv");

    const res = await getBook(accessToken, bookId);

    expect(res.status).toBe(200);
    expect(res.body.loanInfo.loanUiStatus).toBe("overdue");
  });

  it("reports a loan due 2026-11-14 as return soon to a UTC reader still on that day", async () => {
    const { accessToken, bookId } = await borrowDueOnNovember14("UTC");

    const res = await getBook(accessToken, bookId);

    expect(res.status).toBe(200);
    expect(res.body.loanInfo.loanUiStatus).toBe("return_soon");
  });

  it("shows a Kyiv reader the same overdue badge on the book as on the loans list", async () => {
    const { accessToken, bookId } = await borrowDueOnNovember14("Europe/Kyiv");

    const book = await getBook(accessToken, bookId);
    const loans = await listLoans(accessToken);

    expect([book.body.loanInfo.loanUiStatus, loans.body.items[0].loanUiStatus]).toEqual([
      "overdue",
      "overdue",
    ]);
  });
});

describe("POST /api/books/:id/loan/extend on the reader's calendar day", () => {
  const KYIV_PAST_MIDNIGHT_AFTER_DUE_DAY = Object.freeze({
    dueDate: "2026-11-16",
    instant: new Date("2026-11-16T23:00:00.000Z"),
    loanDate: "2026-11-01",
  });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(KYIV_PAST_MIDNIGHT_AFTER_DUE_DAY.instant);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function borrowDune({
    expectedReturnDate,
    timezone,
  }: {
    expectedReturnDate: Nullable<string>;
    timezone: string;
  }): Promise<{ accessToken: string; bookId: string }> {
    const { accessToken } = await registerReaderInTimezone({ context, timezone });
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      title: "Dune",
    });
    const loan = await createLoan(accessToken, created.body.id, {
      direction: "borrowed",
      expectedReturnDate,
      loanDate: KYIV_PAST_MIDNIGHT_AFTER_DUE_DAY.loanDate,
      personName: "Olha",
    });
    expect(loan.status).toBe(200);
    return { accessToken, bookId: created.body.id };
  }

  function extendLoan(accessToken: string, id: string, days: number): request.Test {
    return request(app.getHttpServer())
      .post(`/api/books/${id}/loan/extend`)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ days });
  }

  it("extends from the Kyiv reader's 2026-11-17 when the loan fell due on 2026-11-16", async () => {
    const { accessToken, bookId } = await borrowDune({
      expectedReturnDate: KYIV_PAST_MIDNIGHT_AFTER_DUE_DAY.dueDate,
      timezone: "Europe/Kyiv",
    });

    const res = await extendLoan(accessToken, bookId, 7);

    expect(res.status).toBe(200);
    expect(res.body.loanInfo.expectedReturnDate).toBe("2026-11-24");
  });

  it("extends from the 2026-11-16 return date for a UTC reader still on that day", async () => {
    const { accessToken, bookId } = await borrowDune({
      expectedReturnDate: KYIV_PAST_MIDNIGHT_AFTER_DUE_DAY.dueDate,
      timezone: "UTC",
    });

    const res = await extendLoan(accessToken, bookId, 7);

    expect(res.status).toBe(200);
    expect(res.body.loanInfo.expectedReturnDate).toBe("2026-11-23");
  });

  it("returns 409 when the active loan has no return date to extend", async () => {
    const { accessToken, bookId } = await borrowDune({
      expectedReturnDate: null,
      timezone: "Europe/Kyiv",
    });

    const res = await extendLoan(accessToken, bookId, 7);

    expect(res.status).toBe(409);
    expect(res.body.code).toBe(LOAN_ERROR_CODES.extendRequiresReturnDate);
  });
});
