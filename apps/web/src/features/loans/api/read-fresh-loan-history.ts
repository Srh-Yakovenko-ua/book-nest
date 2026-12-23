import type { LoanHistoryDetailView } from "@app/shared";

import { LoanHistoryDetailViewSchema } from "@app/shared";

import { loanHistoryControllerDetail } from "@/shared/api/generated/endpoints/loans/loans";

export async function readFreshLoanHistory(loanId: string): Promise<LoanHistoryDetailView> {
  return LoanHistoryDetailViewSchema.parse(await loanHistoryControllerDetail(loanId));
}
