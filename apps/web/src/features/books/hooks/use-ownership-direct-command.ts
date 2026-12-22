import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { toLoanErrorKey, useReturnLoan } from "@/features/loans";
import { assertNever } from "@/lib/assert-never";
import { linkSavedToast } from "@/lib/recovery-feedback";

import { useMarkOwned, useRemoveOwned } from "../api/use-ownership";

export type OwnershipMutation = "markOwned" | "removeOwned" | "returnLoan";

export function useOwnershipDirectCommand() {
  const t = useTranslations("books.details.ownership.toast");
  const tLoanErrors = useTranslations("books.details.loan.errors");

  const markOwned = useMarkOwned();
  const removeOwned = useRemoveOwned();
  const returnLoan = useReturnLoan();

  const inFlight = useRef(false);
  const [pending, setPending] = useState<Nullable<OwnershipMutation>>(null);

  function mutationFor(mutation: OwnershipMutation) {
    switch (mutation) {
      case "markOwned":
        return markOwned;
      case "removeOwned":
        return removeOwned;
      case "returnLoan":
        return returnLoan;
      default:
        return assertNever(mutation);
    }
  }

  function run({
    bookId,
    mutation,
    onSuccess,
  }: {
    bookId: string;
    mutation: OwnershipMutation;
    onSuccess?: () => void;
  }) {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(mutation);
    mutationFor(mutation).mutate(bookId, {
      onError: (error) => {
        const loanErrorKey = toLoanErrorKey(error);
        toast.error(loanErrorKey === "generic" ? t("error") : tLoanErrors(loanErrorKey));
      },
      onSettled: () => {
        inFlight.current = false;
        setPending(null);
      },
      onSuccess: (updated) => {
        linkSavedToast({ toastId: toast.success(t("updated")), write: updated });
        onSuccess?.();
      },
    });
  }

  return { pending, run };
}
