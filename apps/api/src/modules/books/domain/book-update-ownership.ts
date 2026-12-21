import type { OwnershipStatus, UpdateBookInput } from "@app/shared";

import { OwnershipStatusSchema } from "@app/shared";

import type { BookWithRelations } from "../infrastructure/books.repository.js";

type OwnershipEdit = {
  ownershipStatus: OwnershipStatus;
  touchesDelivery: boolean;
  touchesLoan: boolean;
  touchesPurchase: boolean;
};

export function resolveOwnershipEdit({
  current,
  input,
}: {
  current: BookWithRelations;
  input: UpdateBookInput;
}): OwnershipEdit {
  const touchesStatus = input.ownershipStatus !== undefined;
  return {
    ownershipStatus: input.ownershipStatus ?? OwnershipStatusSchema.parse(current.ownershipStatus),
    touchesDelivery: touchesStatus || input.deliveryInfo !== undefined,
    touchesLoan: touchesStatus || input.loanInfo !== undefined,
    touchesPurchase: touchesStatus || input.purchaseInfo !== undefined,
  };
}
