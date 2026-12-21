import type { EditBookGuard, Nullable, UpdateBookInput } from "@app/shared";

import {
  BOOK_EDIT_ERROR_CODES,
  type BookEditConflictDetails,
  isClosedReadingStatus,
  isGuardFreeBookEdit,
  ReadingStatusSchema,
  resolveEditGuardKeys,
} from "@app/shared";
import { createHash } from "node:crypto";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { BookWithRelations } from "../infrastructure/books.repository.js";

import { BadRequestError, ConflictError } from "../../../core/exceptions/errors.js";
import { toNullableIsoDate } from "../../../core/iso-date.js";

type GuardValue =
  | Nullable<boolean | number | string>
  | readonly string[]
  | { readonly [field: string]: GuardValue };

const GUARD_TOKEN_LENGTH = 22;

const GUARD_MESSAGES = {
  conflict: "The book was changed after it was opened for editing",
  guardRequired: "Expected values are required for the edited book fields",
} as const;

export function assertBookEditGuard({
  book,
  input,
}: {
  book: BookWithRelations;
  input: UpdateBookInput;
}): void {
  if (isGuardFreeBookEdit(input)) {
    return;
  }

  const { expectedEdit = {} } = input;
  const touchedKeys = resolveEditGuardKeys(input);

  const unguardedKeys = touchedKeys.filter((guardKey) => expectedEdit[guardKey] === undefined);
  if (unguardedKeys.length > 0) {
    throw new BadRequestError(GUARD_MESSAGES.guardRequired, {
      code: BOOK_EDIT_ERROR_CODES.guardRequired,
      details: { missingKeys: unguardedKeys },
    });
  }

  const currentGuard = buildBookEditGuard(book);
  const conflictKeys = touchedKeys.filter(
    (guardKey) => expectedEdit[guardKey] !== currentGuard[guardKey],
  );
  if (conflictKeys.length > 0) {
    throw new ConflictError(GUARD_MESSAGES.conflict, {
      code: BOOK_EDIT_ERROR_CODES.conflict,
      details: { conflictKeys } satisfies BookEditConflictDetails,
    });
  }
}

export function buildBookEditGuard(book: BookWithRelations): EditBookGuard {
  return {
    ageCategory: toGuardToken(book.ageCategory),
    authors: toGuardToken(book.authors.map((bookAuthor) => bookAuthor.authorId)),
    cover: toGuardToken(book.coverMediaId),
    dedication: toGuardToken({
      isFavorite: book.isFavoriteDedication,
      text: book.dedication,
    }),
    description: toGuardToken(book.description),
    favorite: toGuardToken(book.isFavorite),
    formats: toGuardToken(toSortedSet(book.formats)),
    genres: toGuardToken(toSortedSet(book.genres)),
    illustrator: toGuardToken(book.illustrator),
    isbn: toGuardToken(book.isbn),
    language: toGuardToken(book.language),
    lists: toGuardToken(toSortedSet(book.lists.map((item) => item.listId))),
    originalTitle: toGuardToken(book.originalTitle),
    ownership: toGuardToken(toOwnershipValue(book)),
    publicationYear: toGuardToken(book.publicationYear),
    publisher: toGuardToken(book.publisherId),
    queue: toGuardToken(toQueueValue(book)),
    reading: toGuardToken(toReadingValue(book)),
    seriesPlacement: toGuardToken({ partNumber: book.partNumber, seriesId: book.seriesId }),
    tags: toGuardToken(toSortedSet(book.tags.map((bookTag) => bookTag.tagId))),
    title: toGuardToken(book.title),
    translator: toGuardToken(book.translator),
  };
}

function toActiveLoanValue(book: BookWithRelations): GuardValue {
  const loan = book.loans[0];
  if (loan === undefined) {
    return null;
  }

  return {
    contact: loan.contact,
    expectedReturnDate: toNullableIsoDate(loan.expectedReturnDate),
    id: loan.id,
    loanContactId: loan.loanContactId,
    loanDate: toNullableIsoDate(loan.loanDate),
    note: loan.note,
    personName: loan.personName,
    remindBeforeDays: loan.remindBeforeDays,
    remindToReturn: loan.remindToReturn,
    type: loan.type,
  };
}

function toActiveOrderValue(book: BookWithRelations): GuardValue {
  const item = book.orderItems.find(
    (orderItem) => orderItem.cancelledAt === null && orderItem.receivedAt === null,
  );
  if (item === undefined) {
    return null;
  }

  const { order, shipment } = item;
  return {
    currency: order.currency,
    isFree: order.isFree,
    itemId: item.id,
    note: order.note,
    orderDate: toNullableIsoDate(order.orderDate),
    orderId: item.orderId,
    orderNumber: order.orderNumber,
    price: toDecimalValue(item.price),
    shipment:
      shipment === null
        ? null
        : {
            deliveryServiceId: shipment.deliveryServiceId,
            deliveryServiceName: shipment.deliveryServiceName,
            expectedDeliveryDate: toNullableIsoDate(shipment.expectedDeliveryDate),
            id: shipment.id,
            status: shipment.status,
            trackingNumber: shipment.trackingNumber,
            trackingUrl: shipment.trackingUrl,
          },
    storeName: order.storeName,
  };
}

function toDecimalValue(value: Nullable<Prisma.Decimal>): Nullable<string> {
  return value === null ? null : value.toString();
}

function toGuardToken(value: GuardValue): string {
  return createHash("sha256")
    .update(JSON.stringify(value))
    .digest("base64url")
    .slice(0, GUARD_TOKEN_LENGTH);
}

function toOwnershipValue(book: BookWithRelations): GuardValue {
  return {
    loan: toActiveLoanValue(book),
    order: toActiveOrderValue(book),
    purchase: toPurchaseValue(book),
    status: book.ownershipStatus,
  };
}

function toPurchaseValue(book: BookWithRelations): GuardValue {
  const { purchaseInfo } = book;
  if (purchaseInfo === null) {
    return null;
  }

  return {
    currency: purchaseInfo.currency,
    expectedPrice: toDecimalValue(purchaseInfo.expectedPrice),
    note: purchaseInfo.note,
    purchasedAt: toNullableIsoDate(purchaseInfo.purchasedAt),
    storeName: purchaseInfo.storeName,
    storeUrl: purchaseInfo.storeUrl,
  };
}

function toQueueValue(book: BookWithRelations): GuardValue {
  return {
    customText: book.queuePriorityReasonCustomText,
    isClosed: isClosedReadingStatus(ReadingStatusSchema.parse(book.readingStatus)),
    isQueued: book.queuePosition !== null,
    priority: book.queuePriority,
    reason: book.queuePriorityReason,
    targetDate: toNullableIsoDate(book.queuePriorityTargetDate),
  };
}

function toReadingValue(book: BookWithRelations): GuardValue {
  const progress = book.readingProgress;
  return {
    abandonedAt: toNullableIsoDate(progress?.abandonedAt ?? null),
    currentPage: progress?.currentPage ?? null,
    finishedAt: toNullableIsoDate(progress?.finishedAt ?? null),
    impression: progress?.impression ?? null,
    note: progress?.note ?? null,
    pagesCount: book.pagesCount,
    pagesCountUnavailable: book.pagesCountUnavailable,
    pausedAt: toNullableIsoDate(progress?.pausedAt ?? null),
    rating: progress?.rating ?? null,
    startedAt: toNullableIsoDate(progress?.startedAt ?? null),
    status: book.readingStatus,
  };
}

function toSortedSet(values: readonly string[]): string[] {
  return [...new Set(values)].sort();
}
