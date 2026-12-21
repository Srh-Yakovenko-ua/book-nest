import type { QuoteCreateIntent } from "@app/shared";

import { QUOTE_CREATE_ERROR_CODES } from "@app/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { TransactionRunner } from "../../../core/database/transaction-runner.js";
import type { MediaService } from "../../media/index.js";
import type { QuoteCreateReceiptsRepository } from "../infrastructure/quote-create-receipts.repository.js";
import type {
  QuotesRepository,
  QuoteWithBook,
  QuoteWriteData,
} from "../infrastructure/quotes.repository.js";

import { TRASH_RETENTION } from "../../../core/trash-retention.js";
import { fakeOf } from "../../../test/fake.js";
import { digestQuoteCreateTarget } from "./quote-create-digest.js";
import { QuoteCreateIntentService } from "./quote-create-intent.service.js";

const NOW = new Date("2026-05-02T10:00:00.000Z");
const EXPIRES_AT = new Date("2026-05-03T09:59:00.000Z");
const USER_ID = "11111111-1111-4111-8111-111111111111";
const BOOK_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_BOOK_ID = "66666666-6666-4666-8666-666666666666";
const QUOTE_ID = "33333333-3333-4333-8333-333333333333";
const TX = { tx: true };

const intent: QuoteCreateIntent = {
  id: "55555555-5555-4555-8555-555555555555",
  issuedAt: "2026-05-02T09:59:00.000Z",
};

const data: QuoteWriteData = {
  chapter: null,
  comment: null,
  isFavorite: false,
  isSpoiler: false,
  page: null,
  text: "Fear is the mind-killer",
};

const command = { bookId: BOOK_ID, data, intent, userId: USER_ID };

const storedQuote = fakeOf<QuoteWithBook>({ id: QUOTE_ID });

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
});

afterEach(() => {
  vi.useRealTimers();
});

function buildHarness({ isReserved = true }: { isReserved?: boolean } = {}) {
  const callOrder: string[] = [];
  const attachQuote = vi.fn().mockResolvedValue(undefined);
  const deleteExpired = vi.fn().mockResolvedValue(0);
  const find = vi.fn().mockResolvedValue({
    expiresAt: EXPIRES_AT,
    quoteId: QUOTE_ID,
    targetDigest: digestQuoteCreateTarget({
      bookId: BOOK_ID,
      data,
      issuedAt: new Date(intent.issuedAt),
    }),
  });
  const reserve = vi.fn().mockImplementation(() => {
    callOrder.push("reserve");
    return Promise.resolve(isReserved);
  });
  const insert = vi.fn().mockImplementation(() => {
    callOrder.push("insert");
    return Promise.resolve(storedQuote);
  });
  const findOwnedQuote = vi.fn().mockResolvedValue(storedQuote);
  const run = vi.fn().mockImplementation((callback: (tx: unknown) => unknown) => callback(TX));
  const service = new QuoteCreateIntentService(
    fakeOf<MediaService>({ buildViewOrNull: () => null }),
    fakeOf<QuotesRepository>({ findOwnedQuote }),
    fakeOf<QuoteCreateReceiptsRepository>({ attachQuote, deleteExpired, find, reserve }),
    fakeOf<TransactionRunner>({ run }),
  );
  return {
    attachQuote,
    callOrder,
    deleteExpired,
    find,
    findOwnedQuote,
    insert,
    reserve,
    run,
    service,
  };
}

describe("QuoteCreateIntentService.createOnce", () => {
  it("reserves the receipt before the quote and links them in one transaction", async () => {
    const { attachQuote, callOrder, insert, reserve, run, service } = buildHarness();

    const created = await service.createOnce({ ...command, insert });

    expect(created).toBe(storedQuote);
    expect(run).toHaveBeenCalledOnce();
    expect(callOrder).toEqual(["reserve", "insert"]);
    expect(reserve).toHaveBeenCalledWith(
      expect.objectContaining({
        acceptedAt: NOW,
        expiresAt: EXPIRES_AT,
        intentId: intent.id,
        userId: USER_ID,
      }),
      TX,
    );
    expect(insert).toHaveBeenCalledWith(TX);
    expect(attachQuote).toHaveBeenCalledWith(
      { intentId: intent.id, quoteId: QUOTE_ID, userId: USER_ID },
      TX,
    );
  });

  it("returns the stored quote without a second insert when the intent is taken", async () => {
    const { attachQuote, insert, service } = buildHarness({ isReserved: false });

    const replayed = await service.createOnce({ ...command, insert });

    expect(replayed).toBe(storedQuote);
    expect(insert).not.toHaveBeenCalled();
    expect(attachQuote).not.toHaveBeenCalled();
  });

  it.each([
    { change: { data: { ...data, isSpoiler: true } }, title: "payload" },
    { change: { bookId: OTHER_BOOK_ID }, title: "book" },
    {
      change: { intent: { ...intent, issuedAt: "2026-05-02T09:58:00.000Z" } },
      title: "issue time",
    },
  ])("rejects a taken intent with a different $title", async ({ change }) => {
    const { findOwnedQuote, insert, service } = buildHarness({ isReserved: false });

    await expect(service.createOnce({ ...command, insert, ...change })).rejects.toMatchObject({
      code: QUOTE_CREATE_ERROR_CODES.intentMismatch,
      status: 409,
    });
    expect(findOwnedQuote).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it("answers unavailable when the receipt no longer holds a digest", async () => {
    const { find, insert, service } = buildHarness({ isReserved: false });
    find.mockResolvedValue({ expiresAt: EXPIRES_AT, quoteId: null, targetDigest: null });

    await expect(service.createOnce({ ...command, insert })).rejects.toMatchObject({
      code: QUOTE_CREATE_ERROR_CODES.intentUnavailable,
      status: 409,
    });
  });

  it.each([
    { issuedAt: "2026-05-01T09:59:59.999Z", title: "just over 24 hours ago" },
    { issuedAt: "2026-05-02T10:05:00.001Z", title: "just past the allowed clock skew" },
  ])("rejects an intent issued $title before opening a transaction", async ({ issuedAt }) => {
    const { insert, run, service } = buildHarness();

    await expect(
      service.createOnce({ ...command, insert, intent: { ...intent, issuedAt } }),
    ).rejects.toMatchObject({
      code: QUOTE_CREATE_ERROR_CODES.intentExpired,
      details: { serverTime: "2026-05-02T10:00:00.000Z" },
      status: 409,
    });
    expect(run).not.toHaveBeenCalled();
  });

  it.each(["2026-05-01T10:00:00.000Z", "2026-05-02T10:05:00.000Z"])(
    "accepts an intent issued on the border of the window at %s",
    async (issuedAt) => {
      const { insert, service } = buildHarness();

      await expect(
        service.createOnce({ ...command, insert, intent: { ...intent, issuedAt } }),
      ).resolves.toBe(storedQuote);
    },
  );

  it("does not link a receipt when the insert fails", async () => {
    const { attachQuote, insert, service } = buildHarness();
    insert.mockRejectedValue(new Error("insert failed"));

    await expect(service.createOnce({ ...command, insert })).rejects.toThrow("insert failed");
    expect(attachQuote).not.toHaveBeenCalled();
  });
});

describe("QuoteCreateIntentService.deleteExpiredReceipts", () => {
  it("keeps deleting until a batch comes back short", async () => {
    const { deleteExpired, service } = buildHarness();
    deleteExpired
      .mockResolvedValueOnce(TRASH_RETENTION.reconcileBatchSize)
      .mockResolvedValueOnce(3);

    await service.deleteExpiredReceipts();

    expect(deleteExpired).toHaveBeenCalledTimes(2);
    expect(deleteExpired).toHaveBeenCalledWith({
      limit: TRASH_RETENTION.reconcileBatchSize,
      now: NOW,
    });
  });
});
