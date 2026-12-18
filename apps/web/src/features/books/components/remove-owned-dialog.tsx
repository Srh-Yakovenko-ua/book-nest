"use client";

import type { BookView } from "@app/shared";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import { useOwnershipDirectCommand } from "../hooks/use-ownership-direct-command";
import { PurchaseDetails } from "./purchase-details";

export function RemoveOwnedDialog({
  book,
  onClose,
  onSuccess,
}: {
  book: BookView;
  onClose: () => void;
  onSuccess?: () => void;
}) {
  const t = useTranslations("books.ownershipActions.removeOwned");
  const direct = useOwnershipDirectCommand();
  const isRemoving = direct.pending !== null;

  return (
    <AlertDialog
      onOpenChange={(open) => {
        if (!open && !isRemoving) onClose();
      }}
      open
    >
      <AlertDialogContent aria-busy={isRemoving} size="sm">
        <AlertDialogHeader>
          <AlertDialogMedia>
            <UiIcon name="alert-triangle" size={24} />
          </AlertDialogMedia>
          <AlertDialogTitle>{t("title", { title: book.title })}</AlertDialogTitle>
          <AlertDialogDescription>{t("description")}</AlertDialogDescription>
        </AlertDialogHeader>
        {book.purchaseInfo === null ? null : (
          <PurchaseDetails heading={t("purchaseLoss")} info={book.purchaseInfo} />
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isRemoving}>{t("cancel")}</AlertDialogCancel>
          <AlertDialogAction
            disabled={isRemoving}
            onClick={(event) => {
              event.preventDefault();
              direct.run({
                bookId: book.id,
                mutation: "removeOwned",
                onSuccess: () => {
                  onSuccess?.();
                  onClose();
                },
              });
            }}
            variant="destructive"
          >
            {isRemoving ? t("removing") : t("confirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
