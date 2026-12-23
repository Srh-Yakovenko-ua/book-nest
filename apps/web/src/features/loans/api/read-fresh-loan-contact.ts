import type { LoanContactView } from "@app/shared";

import { LoanContactViewSchema } from "@app/shared";

import { loanContactsControllerDetail } from "@/shared/api/generated/endpoints/loans/loans";

export async function readFreshLoanContact(contactId: string): Promise<LoanContactView> {
  return LoanContactViewSchema.parse(await loanContactsControllerDetail(contactId));
}
