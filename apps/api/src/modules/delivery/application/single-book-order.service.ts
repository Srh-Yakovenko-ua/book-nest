import type { ActiveShipmentStatus, Currency, Nullable } from "@app/shared";

import {
  CurrencySchema,
  DELIVERY_ERROR_CODES,
  ShipmentStatusSchema,
  validateOrderInvariant,
} from "@app/shared";
import { Injectable } from "@nestjs/common";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { BookOrderItemWithContext } from "../infrastructure/book-order-items.repository.js";
import type { BookOrderPatch, NewShipmentData } from "../infrastructure/book-orders.repository.js";
import type { ShipmentPatch } from "../infrastructure/shipments.repository.js";

import { assertNever } from "../../../core/assert-never.js";
import { TransactionRunner } from "../../../core/database/transaction-runner.js";
import { BadRequestError, ConflictError, NotFoundError } from "../../../core/exceptions/errors.js";
import { NO_STORE_NAME } from "../domain/book-delivery.mapper.js";
import { evaluateShipmentEdit } from "../domain/shipment-transition.js";
import { BookOrderItemsRepository } from "../infrastructure/book-order-items.repository.js";
import { BookOrdersRepository } from "../infrastructure/book-orders.repository.js";
import { ShipmentsRepository } from "../infrastructure/shipments.repository.js";
import {
  assertShipmentsExpectedAfter,
  DELIVERY_WRITE_MESSAGES,
  sharedOrderError,
  sharedShipmentError,
  shipmentNotActiveError,
  toActiveOrderItemConflict,
} from "./delivery-write-errors.js";
import { ShipmentDeliveryServiceResolver } from "./shipment-delivery-service.resolver.js";

export type NewSingleBookOrder = {
  currency: Nullable<Currency>;
  deliveryService: Nullable<string>;
  expectedDeliveryDate: Nullable<Date>;
  hasShipment: boolean;
  isFree: boolean;
  note: Nullable<string>;
  orderDate: Nullable<Date>;
  orderNumber: Nullable<string>;
  price: Nullable<number>;
  status: ActiveShipmentStatus;
  storeName: Nullable<string>;
  trackingNumber: Nullable<string>;
  trackingUrl: Nullable<string>;
};

export type SingleBookOrderBlockChange =
  | { cancelledAt: Date; kind: "cancel" }
  | { create: NewSingleBookOrder; kind: "upsertActive"; update: SingleBookOrderPatch }
  | { kind: "skip" };

export type SingleBookOrderPatch = {
  currency?: Nullable<Currency>;
  deliveryService?: Nullable<string>;
  expectedDeliveryDate?: Nullable<Date>;
  isFree?: boolean;
  note?: Nullable<string>;
  orderDate?: Nullable<Date>;
  orderNumber?: Nullable<string>;
  price?: Nullable<number>;
  status?: ActiveShipmentStatus;
  storeName?: Nullable<string>;
  trackingNumber?: Nullable<string>;
  trackingUrl?: Nullable<string>;
};

@Injectable()
export class SingleBookOrderService {
  constructor(
    private readonly bookOrdersRepository: BookOrdersRepository,
    private readonly bookOrderItemsRepository: BookOrderItemsRepository,
    private readonly shipmentsRepository: ShipmentsRepository,
    private readonly deliveryServiceResolver: ShipmentDeliveryServiceResolver,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async applyBlock(
    {
      bookId,
      change,
      userId,
    }: {
      bookId: string;
      change: SingleBookOrderBlockChange;
      userId: string;
    },
    client: Prisma.TransactionClient,
  ): Promise<void> {
    switch (change.kind) {
      case "cancel":
        await this.bookOrderItemsRepository.cancelActiveForBooks(
          { bookIds: [bookId], cancelledAt: change.cancelledAt, cancelReason: null, userId },
          client,
        );
        return;
      case "skip":
        return;
      case "upsertActive": {
        const active = await this.bookOrderItemsRepository.findActiveForBook(
          { bookId, userId },
          client,
        );
        if (active === null) {
          await this.create({ bookId, draft: change.create, userId }, client);
          return;
        }
        const locked = await this.lockActiveItem({ client, item: active, userId });
        await this.patchItemContext({ client, item: locked, patch: change.update, userId });
        return;
      }
      default:
        return assertNever(change);
    }
  }

  async create(
    {
      bookId,
      draft,
      userId,
    }: {
      bookId: string;
      draft: NewSingleBookOrder;
      userId: string;
    },
    client: Prisma.TransactionClient,
  ): Promise<void> {
    const service = draft.hasShipment
      ? await this.deliveryServiceResolver.resolve({ name: draft.deliveryService, userId }, client)
      : { deliveryServiceId: null, deliveryServiceName: null };
    const financials = validatedFinancials({
      currency: draft.currency,
      isFree: draft.isFree,
      itemPrices: draft.isFree ? [] : [draft.price],
    });

    try {
      const order = await this.bookOrdersRepository.create(
        {
          items: [{ bookId, price: draft.price }],
          order: {
            currency: draft.currency,
            deliveryPrice: null,
            discount: null,
            isFree: draft.isFree,
            note: draft.note,
            orderDate: draft.orderDate,
            orderNumber: draft.orderNumber,
            storeName: draft.storeName ?? NO_STORE_NAME,
            totalAmount: financials.effectiveTotalAmount,
          },
          shipments: draft.hasShipment
            ? [{ bookIds: [bookId], data: toNewShipmentData({ draft, service }) }]
            : [],
          userId,
        },
        client,
      );
      if (order === null) {
        throw new NotFoundError(DELIVERY_WRITE_MESSAGES.bookNotFound);
      }
    } catch (error) {
      throw toActiveOrderItemConflict(error);
    }
  }

  updateActiveItem({
    itemId,
    patch,
    userId,
  }: {
    itemId: string;
    patch: SingleBookOrderPatch;
    userId: string;
  }): Promise<void> {
    return this.transactionRunner.run(async (tx) => {
      const item = await this.bookOrderItemsRepository.findOwnedById({ itemId, userId }, tx);
      if (item === null) {
        throw new NotFoundError(DELIVERY_WRITE_MESSAGES.itemNotFound);
      }

      const locked = await this.lockActiveItem({ client: tx, item, userId });
      await this.patchItemContext({ client: tx, item: locked, patch, userId });
    });
  }

  private async attachNewShipment(
    {
      data,
      item,
      userId,
    }: {
      data: NewShipmentData;
      item: BookOrderItemWithContext;
      userId: string;
    },
    client: Prisma.TransactionClient,
  ): Promise<void> {
    const shipment = await this.shipmentsRepository.create(
      { data, orderId: item.orderId, userId },
      client,
    );
    if (shipment === null) {
      throw new NotFoundError(DELIVERY_WRITE_MESSAGES.orderNotFound);
    }

    const moved = await this.bookOrderItemsRepository.moveToShipment(
      { itemIds: [item.id], orderId: item.orderId, shipmentId: shipment.id, userId },
      client,
    );
    if (moved === 0) {
      throw shipmentNotActiveError();
    }
  }

  private async lockActiveItem({
    client,
    item,
    userId,
  }: {
    client: Prisma.TransactionClient;
    item: BookOrderItemWithContext;
    userId: string;
  }): Promise<BookOrderItemWithContext> {
    await this.bookOrdersRepository.acquireOrderLock({ orderId: item.orderId, userId }, client);
    const current = await this.bookOrderItemsRepository.findOwnedById(
      { itemId: item.id, userId },
      client,
    );
    if (current === null || current.cancelledAt !== null || current.receivedAt !== null) {
      throw itemNoLongerActiveError();
    }
    return current;
  }

  private async patchItemContext({
    client,
    item,
    patch,
    userId,
  }: {
    client: Prisma.TransactionClient;
    item: BookOrderItemWithContext;
    patch: SingleBookOrderPatch;
    userId: string;
  }): Promise<void> {
    assertShipmentsExpectedAfter({
      orderDate: patch.orderDate === undefined ? item.order.orderDate : patch.orderDate,
      shipments: mergeShipmentDates({ item, patch }),
    });

    const orderPatch = toOrderPatch(patch);
    const hasExplicitOrderPatch = Object.keys(orderPatch).length > 0;
    const nextPrice = patch.price;
    if (touchesFinancials(patch)) {
      const isFree = patch.isFree ?? item.order.isFree;
      const itemPrices = item.order.items.map((sibling) =>
        sibling.id === item.id && nextPrice !== undefined
          ? nextPrice
          : toMoneyNumber(sibling.price),
      );
      const hasCompleteBreakdown =
        itemPrices.length > 0 && itemPrices.every((price) => price !== null);
      const nextFinancials = validatedFinancials({
        currency: patch.currency ?? toCurrency(item.order.currency),
        deliveryPrice: isFree ? null : toMoneyNumber(item.order.deliveryPrice),
        discount: isFree ? null : toMoneyNumber(item.order.discount),
        isFree,
        itemPrices,
        totalAmount: isFree || hasCompleteBreakdown ? null : toMoneyNumber(item.order.totalAmount),
      });
      orderPatch.totalAmount = nextFinancials.effectiveTotalAmount;
      if (isFree) {
        orderPatch.deliveryPrice = null;
        orderPatch.discount = null;
      }
    }
    if (Object.keys(orderPatch).length > 0) {
      if (hasExplicitOrderPatch && countBooksInOrder(item) > 1) {
        throw sharedOrderError();
      }

      const updated = await this.bookOrdersRepository.updateOwned(
        { data: orderPatch, orderId: item.orderId, userId },
        client,
      );
      if (updated === 0) {
        throw new NotFoundError(DELIVERY_WRITE_MESSAGES.orderNotFound);
      }
    }

    if (nextPrice !== undefined) {
      const priced = await this.bookOrderItemsRepository.updateActivePrice(
        { itemId: item.id, price: nextPrice, userId },
        client,
      );
      if (priced === 0) {
        throw itemNoLongerActiveError();
      }
    }

    await this.patchShipment({ client, item, patch, userId });
  }

  private async patchShipment({
    client,
    item,
    patch,
    userId,
  }: {
    client: Prisma.TransactionClient;
    item: BookOrderItemWithContext;
    patch: SingleBookOrderPatch;
    userId: string;
  }): Promise<void> {
    const serviceSnapshot = await this.deliveryServiceResolver.resolvePatch(
      { name: patch.deliveryService, userId },
      client,
    );
    const shipmentPatch: ShipmentPatch = {
      ...serviceSnapshot,
      ...(patch.expectedDeliveryDate === undefined
        ? {}
        : { expectedDeliveryDate: patch.expectedDeliveryDate }),
      ...(patch.trackingNumber === undefined ? {} : { trackingNumber: patch.trackingNumber }),
      ...(patch.trackingUrl === undefined ? {} : { trackingUrl: patch.trackingUrl }),
    };
    const hasShipmentPatch = Object.keys(shipmentPatch).length > 0 || patch.status !== undefined;
    if (!hasShipmentPatch) {
      return;
    }
    if (countBooksInShipment(item) > 1) {
      throw sharedShipmentError();
    }

    const { shipment } = item;
    if (shipment === null) {
      await this.attachNewShipment(
        {
          data: {
            deliveryServiceId: serviceSnapshot.deliveryServiceId ?? null,
            deliveryServiceName: serviceSnapshot.deliveryServiceName ?? null,
            expectedDeliveryDate: patch.expectedDeliveryDate ?? null,
            note: null,
            pickupUntil: null,
            status: patch.status ?? ShipmentStatusSchema.enum.ordered,
            trackingNumber: patch.trackingNumber ?? null,
            trackingUrl: patch.trackingUrl ?? null,
          },
          item,
          userId,
        },
        client,
      );
      return;
    }

    const status = ShipmentStatusSchema.parse(shipment.status);
    if (evaluateShipmentEdit(status).outcome === "rejected") {
      throw shipmentNotActiveError();
    }

    const updated =
      patch.status === undefined
        ? await this.shipmentsRepository.updateActive(
            { data: shipmentPatch, shipmentId: shipment.id, userId },
            client,
          )
        : await this.shipmentsRepository.updateActiveStatus(
            { data: { ...shipmentPatch, status: patch.status }, shipmentId: shipment.id, userId },
            client,
          );
    if (updated === 0) {
      throw shipmentNotActiveError();
    }
  }
}

function countBooksInOrder(item: BookOrderItemWithContext): number {
  return new Set(item.order.items.map((sibling) => sibling.bookId)).size;
}

function countBooksInShipment(item: BookOrderItemWithContext): number {
  if (item.shipmentId === null) {
    return 1;
  }
  return new Set(
    item.order.items
      .filter((sibling) => sibling.shipmentId === item.shipmentId)
      .map((sibling) => sibling.bookId),
  ).size;
}

function itemNoLongerActiveError(): ConflictError {
  return new ConflictError(DELIVERY_WRITE_MESSAGES.itemNoLongerActive, {
    code: DELIVERY_ERROR_CODES.itemNoLongerActive,
  });
}

function mergeShipmentDates({
  item,
  patch,
}: {
  item: BookOrderItemWithContext;
  patch: SingleBookOrderPatch;
}): { expectedDeliveryDate: Nullable<Date> }[] {
  const patchedDate =
    patch.expectedDeliveryDate === undefined
      ? (item.shipment?.expectedDeliveryDate ?? null)
      : patch.expectedDeliveryDate;

  return [
    { expectedDeliveryDate: patchedDate },
    ...item.order.shipments.filter((shipment) => shipment.id !== item.shipmentId),
  ];
}

function toCurrency(currency: Nullable<string>): Nullable<Currency> {
  return currency === null ? null : CurrencySchema.parse(currency);
}

function toMoneyNumber(amount: Nullable<{ toNumber: () => number }>): Nullable<number> {
  return amount === null ? null : amount.toNumber();
}

function toNewShipmentData({
  draft,
  service,
}: {
  draft: NewSingleBookOrder;
  service: { deliveryServiceId: Nullable<string>; deliveryServiceName: Nullable<string> };
}): NewShipmentData {
  return {
    ...service,
    expectedDeliveryDate: draft.expectedDeliveryDate,
    note: null,
    pickupUntil: null,
    status: draft.status,
    trackingNumber: draft.trackingNumber,
    trackingUrl: draft.trackingUrl,
  };
}

function toOrderPatch(patch: SingleBookOrderPatch): BookOrderPatch {
  return {
    ...(patch.currency === undefined ? {} : { currency: patch.currency }),
    ...(patch.isFree === undefined ? {} : { isFree: patch.isFree }),
    ...(patch.note === undefined ? {} : { note: patch.note }),
    ...(patch.orderDate === undefined ? {} : { orderDate: patch.orderDate }),
    ...(patch.orderNumber === undefined ? {} : { orderNumber: patch.orderNumber }),
    ...(patch.storeName === undefined ? {} : { storeName: patch.storeName ?? NO_STORE_NAME }),
  };
}

function touchesFinancials(patch: SingleBookOrderPatch): boolean {
  return patch.currency !== undefined || patch.isFree !== undefined || patch.price !== undefined;
}

function validatedFinancials(input: Parameters<typeof validateOrderInvariant>[0]) {
  const validation = validateOrderInvariant(input);
  if (validation.error !== null) {
    throw new BadRequestError(validation.error);
  }
  return validation.summary;
}
