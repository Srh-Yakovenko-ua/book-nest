"use client";

import type { LoanHistoryDetailView, Nullable, UpdateLoanHistoryInput } from "@app/shared";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";
import { linkSavedToast } from "@/lib/recovery-feedback";

import { readFreshLoanHistory } from "../api/read-fresh-loan-history";
import {
  useCorrectedLoanHistorySync,
  useCorrectLoanHistory,
} from "../api/use-correct-loan-history";

type LoanCorrection = {
  isSaved: (loan: LoanHistoryDetailView) => boolean;
  mapFieldErrors: (error: unknown) => boolean;
  onLaterInput: () => void;
  payload: UpdateLoanHistoryInput;
  readInput: () => unknown;
};

export function useLoanCorrection({
  loanId,
  messages,
  onDone,
}: {
  loanId: string;
  messages: { error: string; success: string };
  onDone: () => void;
}) {
  const tForm = useTranslations("common.form.errors");
  const correctHistory = useCorrectLoanHistory();
  const syncHistory = useCorrectedLoanHistorySync();
  const outcome = useSubmissionOutcome();
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [hasLaterInput, setHasLaterInput] = useState(false);

  function explainRejection({
    error,
    mapFieldErrors,
  }: Pick<LoanCorrection, "mapFieldErrors"> & { error: unknown }): Nullable<string> {
    if (isApiErrorStatus(error, HTTP_STATUS.notFound)) return tForm("gone");
    return mapFieldErrors(error) ? null : messages.error;
  }

  function correct({ isSaved, mapFieldErrors, onLaterInput, payload, readInput }: LoanCorrection) {
    setFormError(null);
    setHasLaterInput(false);
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) setFormError(explainRejection({ error, mapFieldErrors }));
        else toast.error(messages.error);
      },
      onSaved: ({ hasLaterInput: isEditedSince, isMounted, result }) => {
        linkSavedToast({ toastId: toast.success(messages.success), write: result });
        if (!isMounted) return;
        if (!isEditedSince) {
          onDone();
          return;
        }
        onLaterInput();
        setHasLaterInput(true);
      },
      readInput,
      refreshVerified: () => syncHistory(loanId),
      verify: async () => isSaved(await readFreshLoanHistory(loanId)),
      write: () => correctHistory.mutateAsync({ loanId, payload }),
    });
  }

  return { correct, formError, hasLaterInput, outcome };
}
