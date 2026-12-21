import type { Nullable } from "@app/shared";

import { Injectable } from "@nestjs/common";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { Prisma } from "../../../generated/prisma/client.js";

type QuoteCreateReceiptRow = Prisma.QuoteCreateReceiptGetPayload<{
  select: typeof receiptSelect;
}>;

type ReceiptKey = { intentId: string; userId: string };

type ReserveReceiptInput = ReceiptKey & {
  acceptedAt: Date;
  expiresAt: Date;
  targetDigest: string;
};

const receiptSelect = {
  expiresAt: true,
  quoteId: true,
  targetDigest: true,
} satisfies Prisma.QuoteCreateReceiptSelect;

@Injectable()
export class QuoteCreateReceiptsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async attachQuote(
    { intentId, quoteId, userId }: ReceiptKey & { quoteId: string },
    client: Prisma.TransactionClient,
  ): Promise<void> {
    await client.quoteCreateReceipt.update({
      data: { quoteId },
      where: { userId_intentId: { intentId, userId } },
    });
  }

  async clearDigests(
    { quoteId, userId }: { quoteId: string; userId: string },
    client: Prisma.TransactionClient,
  ): Promise<void> {
    await client.quoteCreateReceipt.updateMany({
      data: { targetDigest: null },
      where: { quoteId, userId },
    });
  }

  deleteExpired({ limit, now }: { limit: number; now: Date }): Promise<number> {
    return this.prisma.$executeRaw(Prisma.sql`
      DELETE FROM quote_create_receipts receipt
      USING (
        SELECT expired.user_id, expired.intent_id
        FROM quote_create_receipts expired
        WHERE expired.expires_at < ${now}::timestamptz
        ORDER BY expired.expires_at ASC
        LIMIT ${limit}
      ) batch
      WHERE receipt.user_id = batch.user_id AND receipt.intent_id = batch.intent_id
    `);
  }

  find(
    { intentId, userId }: ReceiptKey,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<QuoteCreateReceiptRow>> {
    return client.quoteCreateReceipt.findUnique({
      select: receiptSelect,
      where: { userId_intentId: { intentId, userId } },
    });
  }

  async reserve(
    { acceptedAt, expiresAt, intentId, targetDigest, userId }: ReserveReceiptInput,
    client: Prisma.TransactionClient,
  ): Promise<boolean> {
    const reserved = await client.quoteCreateReceipt.createMany({
      data: { acceptedAt, expiresAt, intentId, targetDigest, userId },
      skipDuplicates: true,
    });
    return reserved.count > 0;
  }
}
