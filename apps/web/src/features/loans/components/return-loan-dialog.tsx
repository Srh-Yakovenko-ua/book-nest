"use client";

import type { LoanListItemView } from "@app/shared";

import { useTranslations } from "next-intl";
import { toast } from "sonner";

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
import { linkSavedToast } from "@/lib/recovery-feedback";

import { useReturnLoan } from "../api/use-loan-actions";
import { restoreLoanTriggerFocus } from "../model/loan-focus";

type ReturnLoanDialogProps = {
  loan: LoanListItemView;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function ReturnLoanDialog({ loan, onOpenChange, open }: ReturnLoanDialogProps) {
  const t = useTranslations("loans.return");
  const tActions = useTranslations("books.actions");
  const returnLoan = useReturnLoan();

  const isBorrowed = loan.type === "borrowed_from_someone";

  function onConfirm() {
    returnLoan.mutate(loan.book.id, {
      onError: () => toast.error(t("error")),
      onSuccess: (book) => {
        linkSavedToast({
          toastId: toast.success(
            t(isBorrowed ? "successBorrowed" : "successLent", { title: loan.book.title }),
          ),
          write: book,
        });
        onOpenChange(false);
      },
    });
  }

  return (
    <AlertDialog
      onOpenChange={(next) => {
        if (!returnLoan.isPending) onOpenChange(next);
      }}
      open={open}
    >
      <AlertDialogContent onCloseAutoFocus={(event) => restoreLoanTriggerFocus(event, loan.id)}>
        <AlertDialogHeader>
          <AlertDialogMedia>
            <UiIcon name="check-circle" size={24} />
          </AlertDialogMedia>
          <AlertDialogTitle>
            {isBorrowed ? t("titleBorrowed", { title: loan.book.title }) : t("titleLent")}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {isBorrowed
              ? t("descriptionBorrowed")
              : t("descriptionLent", { title: loan.book.title })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={returnLoan.isPending}>
            {tActions("cancel")}
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={returnLoan.isPending}
            onClick={(event) => {
              event.preventDefault();
              onConfirm();
            }}
          >
            {returnLoan.isPending ? t("returning") : t("confirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
