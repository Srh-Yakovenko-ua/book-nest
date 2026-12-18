import type { BookView, Nullable } from "@app/shared";

import type { UiIconName } from "@/components/icons";

import { assertNever } from "@/lib/assert-never";

export type OwnershipCommand = OwnershipDirectCommand | OwnershipFormCommand | OwnershipLinkCommand;

export type OwnershipCommandPlan = {
  main: readonly OwnershipCommand[];
  notice: Nullable<OwnershipNotice>;
  separate: readonly OwnershipCommand[];
};

export type OwnershipDirectCommand = "markOwned" | "returnBorrowed" | "returnLent";

export type OwnershipFormCommand =
  | "loanBorrowed"
  | "loanLent"
  | "markBought"
  | "removeFromWishlist"
  | "removeOwned"
  | "startDelivery"
  | "wantToBuy";

type OwnershipCommandBook = Pick<BookView, "delivery" | "loanInfo" | "ownershipStatus">;

type OwnershipLinkCommand = "editBook" | "manageLoan" | "openOrder";

type OwnershipNotice = "loanMissing" | "orderMissing";

export const OWNERSHIP_COMMAND_ICONS = {
  editBook: "edit",
  loanBorrowed: "arrow-down-circle",
  loanLent: "arrow-up-right",
  manageLoan: "swap",
  markBought: "check-circle",
  markOwned: "library",
  openOrder: "truck",
  removeFromWishlist: "x-circle",
  removeOwned: "x-circle",
  returnBorrowed: "swap",
  returnLent: "swap",
  startDelivery: "truck",
  wantToBuy: "cart",
} as const satisfies Record<OwnershipCommand, UiIconName>;

export function ownershipCommandPlan(book: OwnershipCommandBook): OwnershipCommandPlan {
  const canOrder = book.delivery.active === null;
  const canLoan = book.loanInfo === null;
  const hasLoan = !canLoan;

  switch (book.ownershipStatus) {
    case "borrowed_from_someone":
      return loanPlan({ hasLoan, returnCommand: "returnBorrowed" });
    case "in_transit":
      return canOrder
        ? { main: ["startDelivery", "editBook"], notice: "orderMissing", separate: [] }
        : { main: ["openOrder"], notice: null, separate: [] };
    case "lent_to_someone":
      return loanPlan({ hasLoan, returnCommand: "returnLent" });
    case "none":
      return {
        main: [
          "wantToBuy",
          "markOwned",
          ...onlyIf({ command: "startDelivery", condition: canOrder }),
          ...onlyIf({ command: "loanBorrowed", condition: canLoan }),
        ],
        notice: null,
        separate: [],
      };
    case "owned":
      return {
        main: onlyIf({ command: "loanLent", condition: canLoan }),
        notice: null,
        separate: ["removeOwned"],
      };
    case "want_to_buy":
      return {
        main: [
          "markBought",
          "markOwned",
          ...onlyIf({ command: "startDelivery", condition: canOrder }),
          ...onlyIf({ command: "loanBorrowed", condition: canLoan }),
        ],
        notice: null,
        separate: ["removeFromWishlist"],
      };
    default:
      return assertNever(book.ownershipStatus);
  }
}

function loanPlan({
  hasLoan,
  returnCommand,
}: {
  hasLoan: boolean;
  returnCommand: "returnBorrowed" | "returnLent";
}): OwnershipCommandPlan {
  if (!hasLoan) return { main: ["editBook"], notice: "loanMissing", separate: [] };
  return { main: ["manageLoan", returnCommand], notice: null, separate: [] };
}

function onlyIf({
  command,
  condition,
}: {
  command: OwnershipCommand;
  condition: boolean;
}): OwnershipCommand[] {
  return condition ? [command] : [];
}
