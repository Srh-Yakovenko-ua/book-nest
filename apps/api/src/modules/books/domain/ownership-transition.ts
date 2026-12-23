import type { MarkBoughtInput, Nullable, OwnershipStatus } from "@app/shared";

import type {
  BookWithRelations,
  OwnershipChangePatch,
  OwnershipPurchaseInfoPatch,
} from "../infrastructure/books.repository.js";

import { parseIsoDate } from "../../../core/iso-date.js";
import { buildBookOwnershipFields } from "./book-ownership-fields.js";

export type OwnershipTransitionInput = OwnershipTransition & {
  current: OwnershipStatus;
  now: Date;
};

type OwnershipTransition =
  | {
      date: string;
      fields: MarkBoughtInput;
      kind: "mark-bought";
      storedPurchase: StoredPurchase;
    }
  | { kind: "mark-owned" }
  | { kind: "remove-from-wishlist" }
  | { kind: "remove-owned" }
  | { kind: "want-to-buy" };

type StoredPurchase = Nullable<
  Pick<NonNullable<BookWithRelations["purchaseInfo"]>, "currency" | "expectedPrice">
>;

const TRANSITION_TARGET_STATUS: Record<OwnershipTransition["kind"], OwnershipStatus> = {
  "mark-bought": "owned",
  "mark-owned": "owned",
  "remove-from-wishlist": "none",
  "remove-owned": "none",
  "want-to-buy": "want_to_buy",
};

export function computeOwnershipChange(input: OwnershipTransitionInput): OwnershipChangePatch {
  const book = buildBookOwnershipFields({
    current: input.current,
    next: TRANSITION_TARGET_STATUS[input.kind],
    now: input.now,
  });

  switch (input.kind) {
    case "mark-bought":
      return { book, purchaseInfo: buildMarkBoughtPatch(input) };
    case "mark-owned":
      return { book, purchaseInfo: "delete" };
    case "remove-from-wishlist":
      return { book, purchaseInfo: "delete" };
    case "remove-owned":
      return { book, purchaseInfo: "delete" };
    case "want-to-buy":
      return { book };
    default: {
      const _exhaustiveCheck: never = input;
      return _exhaustiveCheck;
    }
  }
}

function buildMarkBoughtPatch({
  date,
  fields,
  storedPurchase,
}: {
  date: string;
  fields: MarkBoughtInput;
  storedPurchase: StoredPurchase;
}): OwnershipPurchaseInfoPatch {
  const patch: OwnershipPurchaseInfoPatch = { purchasedAt: parseIsoDate(date) };
  if (fields.storeName !== undefined) {
    patch.storeName = fields.storeName;
  }
  if (fields.expectedPrice !== undefined) {
    patch.expectedPrice = fields.expectedPrice;
  }
  const currency = resolveBoughtCurrency({ fields, storedPurchase });
  if (currency !== undefined) {
    patch.currency = currency;
  }
  return patch;
}

function resolveBoughtCurrency({
  fields,
  storedPurchase,
}: {
  fields: MarkBoughtInput;
  storedPurchase: StoredPurchase;
}): MarkBoughtInput["currency"] {
  if (fields.expectedPrice === null) {
    return null;
  }
  const keepsStoredAmount =
    fields.expectedPrice === undefined &&
    storedPurchase !== null &&
    storedPurchase.expectedPrice !== null &&
    storedPurchase.currency !== null;
  return keepsStoredAmount ? undefined : fields.currency;
}
