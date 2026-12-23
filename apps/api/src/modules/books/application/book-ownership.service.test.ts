import type { BookView, MarkBoughtInput, Nullable } from "@app/shared";

import { afterEach, describe, expect, it, vi } from "vitest";

import type { UserSettingsContextService } from "../../profile/index.js";
import type { GuardedChangeOutcome } from "../infrastructure/books.repository.js";
import type { BooksRepository } from "../infrastructure/books.repository.js";
import type { BookViewAssembler } from "./book-view-assembler.js";

import { TransactionRunner } from "../../../core/database/transaction-runner.js";
import { BadRequestError, ConflictError, NotFoundError } from "../../../core/exceptions/errors.js";
import { Prisma } from "../../../generated/prisma/client.js";
import { fakeOf } from "../../../test/fake.js";
import { computeOwnershipChange } from "../domain/ownership-transition.js";
import { BookStoreLinkRepository } from "../infrastructure/book-store-link.repository.js";
import { BookOwnershipService } from "./book-ownership.service.js";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const BOOK_ID = "22222222-2222-4222-8222-222222222222";
const NOW = new Date("2026-02-01T09:15:00.000Z");

const VIEW = { id: BOOK_ID } as unknown as BookView;

type StoredPurchase = { currency: Nullable<string>; expectedPrice: Prisma.Decimal };

function setup(
  ownershipStatus: string,
  outcome: GuardedChangeOutcome = "applied",
  purchaseInfo: Nullable<StoredPurchase> = null,
) {
  const findOwnedByIdOrThrow = vi.fn().mockResolvedValue({ ownershipStatus, purchaseInfo });
  const applyOwnershipChange = vi.fn().mockResolvedValue(outcome);
  const booksRepository = {
    applyOwnershipChange,
    findOwnedByIdOrThrow,
  } as unknown as BooksRepository;
  const loadView = vi.fn().mockResolvedValue(VIEW);
  const viewAssembler = { loadView } as unknown as BookViewAssembler;

  const storeLinkRepository = {
    acquireBookStoreLinkLock: vi.fn().mockResolvedValue(undefined),
    countByBook: vi.fn().mockResolvedValue(0),
    create: vi.fn().mockResolvedValue({}),
    findByBookAndUrl: vi.fn().mockResolvedValue(null),
    update: vi.fn().mockResolvedValue({}),
  } as unknown as BookStoreLinkRepository;
  const transactionRunner = {
    run: vi.fn().mockImplementation((fn: (tx: unknown) => unknown) => fn({})),
  } as unknown as TransactionRunner;
  const today = vi.fn<UserSettingsContextService["today"]>();

  const service = new BookOwnershipService(
    booksRepository,
    storeLinkRepository,
    transactionRunner,
    viewAssembler,
    fakeOf<UserSettingsContextService>({ today }),
  );

  return { applyOwnershipChange, loadView, service, storeLinkRepository, today };
}

describe("BookOwnershipService.removeFromWishlist", () => {
  it("transitions a want-to-buy book to none and returns the reloaded view", async () => {
    const { applyOwnershipChange, loadView, service } = setup("want_to_buy");

    const result = await service.removeFromWishlist({ bookId: BOOK_ID, userId: USER_ID });

    expect(applyOwnershipChange).toHaveBeenCalledWith(
      USER_ID,
      BOOK_ID,
      {
        book: { ownershipStatus: "none", wishlistAddedAt: null },
        purchaseInfo: "delete",
      },
      { expectedStatuses: ["want_to_buy"] },
    );
    expect(loadView).toHaveBeenCalledWith({ bookId: BOOK_ID, userId: USER_ID });
    expect(result).toBe(VIEW);
  });

  it("applies the same ownership patch as remove-owned", async () => {
    const { applyOwnershipChange, service } = setup("want_to_buy");

    await service.removeFromWishlist({ bookId: BOOK_ID, userId: USER_ID });

    expect(applyOwnershipChange).toHaveBeenCalledWith(
      USER_ID,
      BOOK_ID,
      computeOwnershipChange({ current: "want_to_buy", kind: "remove-owned", now: NOW }),
      { expectedStatuses: ["want_to_buy"] },
    );
  });

  it("surfaces a NOT_IN_WISHLIST conflict when the guarded write loses the status race", async () => {
    const { service } = setup("want_to_buy", "status-conflict");

    const result = service.removeFromWishlist({ bookId: BOOK_ID, userId: USER_ID });

    await expect(result).rejects.toBeInstanceOf(ConflictError);
    await expect(result).rejects.toMatchObject({ code: "NOT_IN_WISHLIST" });
  });

  it("surfaces a NotFoundError when the guarded write finds the book gone", async () => {
    const { service } = setup("want_to_buy", "not-found");

    await expect(
      service.removeFromWishlist({ bookId: BOOK_ID, userId: USER_ID }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it.each(["owned", "none", "in_transit"])(
    "throws a NOT_IN_WISHLIST conflict when the book is %s and leaves the book untouched",
    async (ownershipStatus) => {
      const { applyOwnershipChange, service } = setup(ownershipStatus);

      const result = service.removeFromWishlist({ bookId: BOOK_ID, userId: USER_ID });

      await expect(result).rejects.toBeInstanceOf(ConflictError);
      await expect(result).rejects.toMatchObject({ code: "NOT_IN_WISHLIST" });
      expect(applyOwnershipChange).not.toHaveBeenCalled();
    },
  );
});

describe("BookOwnershipService.wantToBuy", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("stamps the wishlist date with the current time when the book enters the wishlist", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const { applyOwnershipChange, service } = setup("none");

    await service.wantToBuy(USER_ID, BOOK_ID, {});

    expect(applyOwnershipChange).toHaveBeenCalledWith(
      USER_ID,
      BOOK_ID,
      { book: { ownershipStatus: "want_to_buy", wishlistAddedAt: NOW } },
      { expectedStatuses: ["none"] },
      {},
    );
  });
});

describe("BookOwnershipService.markBought", () => {
  const LATE_EVENING_UTC_BEFORE_KYIV_MIDNIGHT = new Date("2026-02-28T22:30:00.000Z");
  const READER_TODAY = "2026-03-01";

  afterEach(() => {
    vi.useRealTimers();
  });

  it("defaults the purchase day to the reader's own calendar day when the input has none", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(LATE_EVENING_UTC_BEFORE_KYIV_MIDNIGHT);
    const { applyOwnershipChange, service, today } = setup("want_to_buy");
    today.mockResolvedValue(READER_TODAY);

    await service.markBought(USER_ID, BOOK_ID, {});

    expect(today).toHaveBeenCalledWith(USER_ID);
    expect(applyOwnershipChange).toHaveBeenCalledWith(
      USER_ID,
      BOOK_ID,
      expect.objectContaining({
        purchaseInfo: { purchasedAt: new Date("2026-03-01T00:00:00.000Z") },
      }),
      { expectedStatuses: ["want_to_buy"] },
    );
  });

  it("keeps a typed purchase day as is without asking for the reader's calendar day", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(LATE_EVENING_UTC_BEFORE_KYIV_MIDNIGHT);
    const { applyOwnershipChange, service, today } = setup("want_to_buy");
    today.mockResolvedValue(READER_TODAY);

    await service.markBought(USER_ID, BOOK_ID, { purchasedAt: "2025-01-15" });

    expect(today).not.toHaveBeenCalled();
    expect(applyOwnershipChange).toHaveBeenCalledWith(
      USER_ID,
      BOOK_ID,
      expect.objectContaining({
        purchaseInfo: { purchasedAt: new Date("2025-01-15T00:00:00.000Z") },
      }),
      { expectedStatuses: ["want_to_buy"] },
    );
  });

  it("judges a lone currency against the purchase stored on the book", async () => {
    const { applyOwnershipChange, service } = setup("want_to_buy", "applied", {
      currency: "UAH",
      expectedPrice: new Prisma.Decimal("299.99"),
    });

    await service.markBought(USER_ID, BOOK_ID, { currency: "EUR", purchasedAt: "2025-01-15" });

    const [, , patch] = applyOwnershipChange.mock.calls[0] as [
      string,
      string,
      { purchaseInfo: object },
    ];
    expect(patch.purchaseInfo).toStrictEqual({ purchasedAt: new Date("2025-01-15T00:00:00.000Z") });
  });

  it("writes the stored currency next to a price that arrives alone", async () => {
    const { applyOwnershipChange, service } = setup("want_to_buy", "applied", {
      currency: "UAH",
      expectedPrice: new Prisma.Decimal("299.99"),
    });

    await service.markBought(USER_ID, BOOK_ID, { expectedPrice: 0, purchasedAt: "2025-01-15" });

    expect(applyOwnershipChange).toHaveBeenCalledWith(
      USER_ID,
      BOOK_ID,
      {
        book: { ownershipStatus: "owned", wishlistAddedAt: null },
        purchaseInfo: {
          currency: "UAH",
          expectedPrice: 0,
          purchasedAt: new Date("2025-01-15T00:00:00.000Z"),
        },
      },
      { expectedStatuses: ["want_to_buy"] },
    );
  });

  it.each<{ input: MarkBoughtInput; label: string; stored: Nullable<StoredPurchase> }>([
    { input: { expectedPrice: 180.5 }, label: "a new price without a currency", stored: null },
    { input: { expectedPrice: 0 }, label: "a zero price without a currency", stored: null },
    {
      input: { currency: null, expectedPrice: 180.5 },
      label: "an explicit null currency next to a price",
      stored: { currency: "UAH", expectedPrice: new Prisma.Decimal("299.99") },
    },
    {
      input: { storeName: "Yakaboo" },
      label: "a legacy amount without a currency",
      stored: { currency: null, expectedPrice: new Prisma.Decimal("299.99") },
    },
  ])("rejects $label and leaves the book untouched", async ({ input, stored }) => {
    const { applyOwnershipChange, loadView, service } = setup("want_to_buy", "applied", stored);

    const result = service.markBought(USER_ID, BOOK_ID, { purchasedAt: "2025-01-15", ...input });

    await expect(result).rejects.toBeInstanceOf(BadRequestError);
    await expect(result).rejects.toMatchObject({ fields: [{ field: "currency" }] });
    expect(applyOwnershipChange).not.toHaveBeenCalled();
    expect(loadView).not.toHaveBeenCalled();
  });

  it("reports the status conflict before a missing currency", async () => {
    const { service } = setup("owned");

    await expect(
      service.markBought(USER_ID, BOOK_ID, { expectedPrice: 180.5 }),
    ).rejects.toMatchObject({ code: "NOT_IN_WISHLIST" });
  });

  it("throws a NOT_IN_WISHLIST conflict when the book is no longer in the wishlist", async () => {
    const { applyOwnershipChange, service } = setup("owned");

    const result = service.markBought(USER_ID, BOOK_ID, {});

    await expect(result).rejects.toBeInstanceOf(ConflictError);
    await expect(result).rejects.toMatchObject({ code: "NOT_IN_WISHLIST" });
    expect(applyOwnershipChange).not.toHaveBeenCalled();
  });
});
