import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../../core/database/prisma.service.js";
import type { Prisma } from "../../../generated/prisma/client.js";

import { SeriesRepository } from "./series.repository.js";

const SERIES_ID = "66666666-6666-4666-8666-666666666666";
const USER_ID = "11111111-1111-4111-8111-111111111111";
const NOW = new Date("2026-06-01T10:00:00.000Z");
const OVERDUE_ROW = {
  deletedAt: new Date("2026-04-01T10:00:00.000Z"),
  purgeAt: new Date("2026-05-01T10:00:00.000Z"),
};

function buildRepository(deletedCount: number): {
  callbackOutcomes: Promise<unknown>[];
  detachBooks: ReturnType<typeof vi.fn>;
  repository: SeriesRepository;
} {
  const detachBooks = vi.fn().mockResolvedValue({ count: 1 });
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([OVERDUE_ROW]),
    book: { updateMany: detachBooks },
    series: { deleteMany: vi.fn().mockResolvedValue({ count: deletedCount }) },
  } as unknown as Prisma.TransactionClient;
  const callbackOutcomes: Promise<unknown>[] = [];
  const prisma = {
    $transaction: vi.fn((callback: (client: Prisma.TransactionClient) => Promise<unknown>) => {
      const outcome = callback(tx);
      callbackOutcomes.push(outcome);
      return outcome;
    }),
  } as unknown as PrismaService;
  return { callbackOutcomes, detachBooks, repository: new SeriesRepository(prisma) };
}

describe("SeriesRepository.hardDeleteIfTrashed", () => {
  it("returns 0 when the conditional delete finds the series restored after the lock", async () => {
    const { repository } = buildRepository(0);

    const purged = await repository.hardDeleteIfTrashed({
      now: NOW,
      seriesId: SERIES_ID,
      userId: USER_ID,
    });

    expect(purged).toBe(0);
  });

  it("rejects the transaction callback so the book detach is rolled back", async () => {
    const { callbackOutcomes, detachBooks, repository } = buildRepository(0);

    await repository.hardDeleteIfTrashed({ now: NOW, seriesId: SERIES_ID, userId: USER_ID });

    expect(detachBooks).toHaveBeenCalledOnce();
    expect(callbackOutcomes).toHaveLength(1);
    await expect(callbackOutcomes[0]).rejects.toThrow();
  });

  it("commits and reports the purge when the conditional delete removes the series", async () => {
    const { callbackOutcomes, repository } = buildRepository(1);

    const purged = await repository.hardDeleteIfTrashed({
      now: NOW,
      seriesId: SERIES_ID,
      userId: USER_ID,
    });

    expect(purged).toBe(1);
    await expect(callbackOutcomes[0]).resolves.toBe(1);
  });
});
