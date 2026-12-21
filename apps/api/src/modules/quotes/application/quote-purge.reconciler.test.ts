import { describe, expect, it, vi } from "vitest";

import type { QuotesRepository } from "../infrastructure/quotes.repository.js";
import type { QuoteCreateIntentService } from "./quote-create-intent.service.js";
import type { QuoteLifecycleService } from "./quote-lifecycle.service.js";

import { fakeOf } from "../../../test/fake.js";
import { QuotePurgeReconciler } from "./quote-purge.reconciler.js";

const QUOTE_ID = "33333333-3333-4333-8333-333333333333";
const USER_ID = "11111111-1111-4111-8111-111111111111";

function overdueQuotes(): QuotesRepository {
  return fakeOf<QuotesRepository>({
    findPurgeCandidates: vi.fn().mockResolvedValue([{ id: QUOTE_ID, userId: USER_ID }]),
  });
}

describe("QuotePurgeReconciler.sweep", () => {
  it("still purges overdue quotes when the receipts cleanup fails", async () => {
    const purge = vi.fn().mockResolvedValue(undefined);
    const deleteExpiredReceipts = vi.fn().mockRejectedValue(new Error("database is busy"));
    const reconciler = new QuotePurgeReconciler(
      overdueQuotes(),
      fakeOf<QuoteLifecycleService>({ purge }),
      fakeOf<QuoteCreateIntentService>({ deleteExpiredReceipts }),
    );

    await expect(reconciler.sweep()).resolves.toBeUndefined();

    expect(purge).toHaveBeenCalledWith({ quoteId: QUOTE_ID, userId: USER_ID });
    expect(deleteExpiredReceipts).toHaveBeenCalledOnce();
  });

  it("still cleans receipts when a quote cannot be purged", async () => {
    const deleteExpiredReceipts = vi.fn().mockResolvedValue(undefined);
    const reconciler = new QuotePurgeReconciler(
      overdueQuotes(),
      fakeOf<QuoteLifecycleService>({ purge: vi.fn().mockRejectedValue(new Error("locked")) }),
      fakeOf<QuoteCreateIntentService>({ deleteExpiredReceipts }),
    );

    await reconciler.sweep();

    expect(deleteExpiredReceipts).toHaveBeenCalledOnce();
  });
});
