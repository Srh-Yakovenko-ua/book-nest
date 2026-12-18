import type { DeliveryView, LoanInfoView, Nullable, OwnershipStatus } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { OwnershipCommand } from "./book-ownership-action";

import { makeBookView } from "../components/book-details.fixtures";
import { ownershipCommandPlan } from "./book-ownership-action";

const ACTIVE_ORDER: DeliveryView = {
  cancelledAt: null,
  cancelReason: null,
  createdAt: "2026-12-01T10:00:00.000Z",
  currency: "UAH",
  deliveryService: "Нова пошта",
  expectedDeliveryDate: "2026-12-20",
  id: "delivery-1",
  isFree: false,
  note: null,
  orderDate: "2026-12-01",
  orderNumber: "A-100",
  price: 450,
  receivedAt: null,
  status: "in_transit",
  storeName: "Yakaboo",
  trackingNumber: null,
  trackingUrl: null,
  updatedAt: "2026-12-01T10:00:00.000Z",
};

const LOAN: LoanInfoView = {
  contact: null,
  expectedReturnDate: "2027-01-15",
  loanContactId: "contact-1",
  loanDate: "2026-12-01",
  loanType: "lent_to_someone",
  loanUiStatus: "on_time",
  note: null,
  personName: "Олена",
  remindBeforeDays: null,
  remindToReturn: false,
};

function planFor({
  delivery = null,
  loanInfo = null,
  ownershipStatus,
}: {
  delivery?: Nullable<DeliveryView>;
  loanInfo?: Nullable<LoanInfoView>;
  ownershipStatus: OwnershipStatus;
}) {
  return ownershipCommandPlan(
    makeBookView({
      delivery: { active: delivery, latest: delivery, totalCount: delivery === null ? 0 : 1 },
      loanInfo,
      ownershipStatus,
    }),
  );
}

describe("ownershipCommandPlan", () => {
  it("offers a book the reader does not have to be wanted, owned, ordered or borrowed", () => {
    expect(planFor({ ownershipStatus: "none" })).toEqual({
      main: ["wantToBuy", "markOwned", "startDelivery", "loanBorrowed"],
      notice: null,
      separate: [],
    });
  });

  it("offers a wishlist book to be bought, owned, ordered or borrowed and keeps its removal apart", () => {
    expect(planFor({ ownershipStatus: "want_to_buy" })).toEqual({
      main: ["markBought", "markOwned", "startDelivery", "loanBorrowed"],
      notice: null,
      separate: ["removeFromWishlist"],
    });
  });

  it("offers an owned book to be lent and keeps its removal apart", () => {
    expect(planFor({ ownershipStatus: "owned" })).toEqual({
      main: ["loanLent"],
      notice: null,
      separate: ["removeOwned"],
    });
  });

  it.each<{ expected: readonly OwnershipCommand[]; ownershipStatus: OwnershipStatus }>([
    { expected: ["wantToBuy", "markOwned", "loanBorrowed"], ownershipStatus: "none" },
    { expected: ["markBought", "markOwned", "loanBorrowed"], ownershipStatus: "want_to_buy" },
  ])(
    "hides the order command for a $ownershipStatus book that already has an active order",
    ({ expected, ownershipStatus }) => {
      expect(planFor({ delivery: ACTIVE_ORDER, ownershipStatus }).main).toEqual(expected);
    },
  );

  it("sends a book in transit to its active order and offers nothing else", () => {
    expect(planFor({ delivery: ACTIVE_ORDER, ownershipStatus: "in_transit" })).toEqual({
      main: ["openOrder"],
      notice: null,
      separate: [],
    });
  });

  it("offers to create the missing order or edit the book for a book in transit without one", () => {
    expect(planFor({ ownershipStatus: "in_transit" })).toEqual({
      main: ["startDelivery", "editBook"],
      notice: "orderMissing",
      separate: [],
    });
  });

  it.each<{ ownershipStatus: OwnershipStatus; returnCommand: OwnershipCommand }>([
    { ownershipStatus: "borrowed_from_someone", returnCommand: "returnBorrowed" },
    { ownershipStatus: "lent_to_someone", returnCommand: "returnLent" },
  ])(
    "offers to manage the loan, then $returnCommand, for a $ownershipStatus book",
    ({ ownershipStatus, returnCommand }) => {
      expect(planFor({ loanInfo: LOAN, ownershipStatus })).toEqual({
        main: ["manageLoan", returnCommand],
        notice: null,
        separate: [],
      });
    },
  );

  it.each<{ ownershipStatus: OwnershipStatus }>([
    { ownershipStatus: "borrowed_from_someone" },
    { ownershipStatus: "lent_to_someone" },
  ])(
    "asks to update the data instead of a return for a $ownershipStatus book with no loan record",
    ({ ownershipStatus }) => {
      expect(planFor({ ownershipStatus })).toEqual({
        main: ["editBook"],
        notice: "loanMissing",
        separate: [],
      });
    },
  );
});
