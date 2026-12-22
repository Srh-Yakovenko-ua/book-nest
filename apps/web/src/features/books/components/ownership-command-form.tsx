"use client";

import type { BookView } from "@app/shared";

import { STORE_LINK_ERROR_CODES } from "@app/shared";
import { useTranslations } from "next-intl";
import { useRef } from "react";
import { toast } from "sonner";

import { RemoveFromWishlistDialog } from "@/features/books-to-buy";
import { isApiErrorCode } from "@/lib/api-errors";
import { assertNever } from "@/lib/assert-never";
import { linkSavedToast } from "@/lib/recovery-feedback";

import type { OwnershipFormCommand } from "../model/book-ownership-action";

import { useRemoveFromWishlist } from "../api/use-ownership";
import { DeliveryDialog } from "./delivery-dialog";
import { LoanDialog } from "./loan-dialog";
import { MarkBoughtDialog } from "./mark-bought-dialog";
import { RemoveOwnedDialog } from "./remove-owned-dialog";
import { WantToBuyDialog } from "./want-to-buy-dialog";

type OwnershipCommandFormProps = {
  book: BookView;
  command: OwnershipFormCommand;
  onClose: () => void;
  onSuccess?: () => void;
};

export function OwnershipCommandForm({
  book,
  command,
  onClose,
  onSuccess,
}: OwnershipCommandFormProps) {
  function closeOnDismiss(open: boolean) {
    if (!open) onClose();
  }

  switch (command) {
    case "loanBorrowed":
      return (
        <LoanDialog
          context={{ book, kind: "book" }}
          direction="borrowed"
          onOpenChange={closeOnDismiss}
          onSuccess={onSuccess}
          open
        />
      );
    case "loanLent":
      return (
        <LoanDialog
          context={{ book, kind: "book" }}
          direction="lent"
          onOpenChange={closeOnDismiss}
          onSuccess={onSuccess}
          open
        />
      );
    case "markBought":
      return (
        <MarkBoughtDialog book={book} onOpenChange={closeOnDismiss} onSuccess={onSuccess} open />
      );
    case "removeFromWishlist":
      return <RemoveFromWishlistCommand bookId={book.id} onClose={onClose} onSuccess={onSuccess} />;
    case "removeOwned":
      return <RemoveOwnedDialog book={book} onClose={onClose} onSuccess={onSuccess} />;
    case "startDelivery":
      return (
        <DeliveryDialog
          book={book}
          mode="create"
          onOpenChange={closeOnDismiss}
          onSuccess={onSuccess}
          open
        />
      );
    case "wantToBuy":
      return (
        <WantToBuyDialog book={book} onOpenChange={closeOnDismiss} onSuccess={onSuccess} open />
      );
    default:
      return assertNever(command);
  }
}

function RemoveFromWishlistCommand({
  bookId,
  onClose,
  onSuccess,
}: {
  bookId: string;
  onClose: () => void;
  onSuccess?: () => void;
}) {
  const t = useTranslations("books.details.ownership");
  const removeFromWishlist = useRemoveFromWishlist();
  const inFlight = useRef(false);

  function confirm() {
    if (inFlight.current) return;
    inFlight.current = true;
    removeFromWishlist.mutate(bookId, {
      onError: (error) =>
        toast.error(
          isApiErrorCode(error, STORE_LINK_ERROR_CODES.NOT_IN_WISHLIST)
            ? t("errors.notInWishlist")
            : t("toast.error"),
        ),
      onSettled: () => {
        inFlight.current = false;
      },
      onSuccess: (updated) => {
        linkSavedToast({ toastId: toast.success(t("toast.updated")), write: updated });
        onSuccess?.();
        onClose();
      },
    });
  }

  return (
    <RemoveFromWishlistDialog
      isPending={removeFromWishlist.isPending}
      onConfirm={confirm}
      onOpenChange={(open) => {
        if (!open && !removeFromWishlist.isPending) onClose();
      }}
      open
    />
  );
}
