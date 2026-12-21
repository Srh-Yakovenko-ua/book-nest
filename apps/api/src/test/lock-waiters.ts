import { expect, vi } from "vitest";
import { z } from "zod";

import type { PrismaService } from "../core/database/prisma.service.js";

const LOCK_WAIT = { intervalMs: 10, timeoutMs: 10_000 } as const;

export const LOCK_HOLDER_TRANSACTION = { timeout: 20_000 } as const;

const WaiterCountRowsSchema = z.array(z.object({ total: z.number().int() }));

export async function waitForLockWaiter(prisma: PrismaService): Promise<void> {
  await vi.waitFor(
    async () => {
      const rows = await prisma.$queryRaw`
        SELECT count(*)::int AS "total"
        FROM pg_stat_activity
        WHERE datname = current_database()
          AND wait_event_type = 'Lock'
      `;
      expect(WaiterCountRowsSchema.parse(rows)).toEqual([{ total: 1 }]);
    },
    { interval: LOCK_WAIT.intervalMs, timeout: LOCK_WAIT.timeoutMs },
  );
}
