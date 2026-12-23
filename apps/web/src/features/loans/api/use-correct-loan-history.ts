import type { LoanHistoryDetailView, UpdateLoanHistoryInput } from "@app/shared";

import { LoanHistoryDetailViewSchema } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { loanHistoryControllerCorrect } from "@/shared/api/generated/endpoints/loans/loans";

import { LOAN_WRITES, loanKeys } from "./loan-keys";

export function useCorrectedLoanHistorySync() {
  const queryClient = useQueryClient();

  return (loanId: string) => {
    void queryClient.invalidateQueries({ queryKey: loanKeys.history.lists });
    void queryClient.invalidateQueries({ queryKey: loanKeys.history.overviews });
    void queryClient.invalidateQueries({ queryKey: loanKeys.history.peoples });
    void queryClient.invalidateQueries({ queryKey: loanKeys.history.detail(loanId) });
  };
}

export function useCorrectLoanHistory() {
  const sync = useCorrectedLoanHistorySync();

  return useMutation({
    mutationFn: async (input: {
      loanId: string;
      payload: UpdateLoanHistoryInput;
    }): Promise<LoanHistoryDetailView> =>
      LoanHistoryDetailViewSchema.parse(
        await loanHistoryControllerCorrect(input.loanId, input.payload),
      ),
    mutationKey: LOAN_WRITES,
    onSuccess: (_detail, { loanId }) => sync(loanId),
  });
}
