import type { BookView, ReadingQueueItemView, UpdatePagesCountItem } from "@app/shared";

import { BookPagesCountSchema } from "@app/shared";
import { z } from "zod";

import type { QueueVolumeGapReason } from "./queue-volume";

import { queueVolumeGapReason } from "./queue-volume";

export const PAGES_COUNT_RANGE = {
  max: BookPagesCountSchema.maxValue ?? Number.MAX_SAFE_INTEGER,
  min: BookPagesCountSchema.minValue ?? 1,
} as const;

const PAPER_FORMAT = "paper";

export type VolumeFormValues = {
  rows: VolumeRowValue[];
};

export type VolumeRowMeta = {
  currentPage: number;
  item: ReadingQueueItemView;
  reason: QueueVolumeGapReason;
};

export type VolumeRowValue = {
  bookId: string;
  expectedUpdatedAt: string;
  pagesCount: string;
  unavailable: boolean;
};

type VolumeMessages = {
  belowCurrentPage: (currentPage: number) => string;
  invalidNumber: string;
  tooBig: string;
  tooSmall: string;
};

export function buildVolumeSchema({
  messages,
  metaByBookId,
}: {
  messages: VolumeMessages;
  metaByBookId: ReadonlyMap<string, VolumeRowMeta>;
}) {
  return z.object({
    rows: z.array(
      z
        .object({
          bookId: z.string(),
          expectedUpdatedAt: z.string(),
          pagesCount: z.string(),
          unavailable: z.boolean(),
        })
        .superRefine((row, ctx) => {
          if (row.unavailable || !isVolumeRowFilled(row)) return;

          const value = Number(row.pagesCount.trim());
          const currentPage = metaByBookId.get(row.bookId)?.currentPage ?? 0;
          const message = pagesCountIssue({ currentPage, messages, value });
          if (message !== null) ctx.addIssue({ code: "custom", message, path: ["pagesCount"] });
        }),
    ),
  });
}

export function canMarkUnavailable(book: BookView): boolean {
  return !book.formats.includes(PAPER_FORMAT);
}

export function isVolumeRowFilled(row: VolumeRowValue): boolean {
  return row.unavailable || row.pagesCount.trim() !== "";
}

export function isVolumeRowSaved({ book, row }: { book: BookView; row: VolumeRowValue }): boolean {
  if (row.unavailable) return book.pagesCountUnavailable;
  return book.pagesCount === Number(row.pagesCount.trim());
}

export function isVolumeRowUntouched({
  current,
  sent,
}: {
  current: VolumeRowValue;
  sent: VolumeRowValue;
}): boolean {
  return (
    current.unavailable === sent.unavailable && current.pagesCount.trim() === sent.pagesCount.trim()
  );
}

export function refreshVolumeMeta({
  book,
  meta,
}: {
  book: BookView;
  meta: VolumeRowMeta;
}): VolumeRowMeta {
  return {
    currentPage: currentPageOf(book),
    item: { ...meta.item, book },
    reason: queueVolumeGapReason(book) ?? meta.reason,
  };
}

export function toPagesCountItems(rows: readonly VolumeRowValue[]): UpdatePagesCountItem[] {
  return rows.filter(isVolumeRowFilled).map((row): UpdatePagesCountItem => {
    const target = { bookId: row.bookId, expectedUpdatedAt: row.expectedUpdatedAt };
    if (row.unavailable) return { ...target, kind: "pages_count_unavailable" };
    return { ...target, kind: "pages_count", pagesCount: Number(row.pagesCount.trim()) };
  });
}

export function volumeSeed(items: readonly ReadingQueueItemView[]) {
  const metaByBookId = new Map<string, VolumeRowMeta>();
  const rows: VolumeRowValue[] = [];

  for (const item of items) {
    const reason = queueVolumeGapReason(item.book);
    if (reason === null) continue;

    metaByBookId.set(item.book.id, { currentPage: currentPageOf(item.book), item, reason });
    rows.push({
      bookId: item.book.id,
      expectedUpdatedAt: item.book.updatedAt,
      pagesCount: "",
      unavailable: false,
    });
  }

  return { metaByBookId, rows };
}

function currentPageOf(book: BookView): number {
  return book.readingProgress?.currentPage ?? 0;
}

function pagesCountIssue({
  currentPage,
  messages,
  value,
}: {
  currentPage: number;
  messages: VolumeMessages;
  value: number;
}): null | string {
  if (!Number.isInteger(value)) return messages.invalidNumber;
  if (value < PAGES_COUNT_RANGE.min) return messages.tooSmall;
  if (value > PAGES_COUNT_RANGE.max) return messages.tooBig;
  if (value < currentPage) return messages.belowCurrentPage(currentPage);
  return null;
}
