import type { LoanContactView, Nullable } from "@app/shared";

import { LoanContactViewSchema } from "@app/shared";
import { useQuery } from "@tanstack/react-query";

import { loanContactsControllerDetail } from "@/shared/api/generated/endpoints/loans/loans";

import { loanKeys } from "./loan-keys";

export function useLoanContact(contactId: Nullable<string>) {
  return useQuery({
    enabled: contactId !== null,
    queryFn: async ({ signal }): Promise<LoanContactView> =>
      LoanContactViewSchema.parse(await loanContactsControllerDetail(contactId ?? "", { signal })),
    queryKey: loanKeys.contacts.detail(contactId ?? ""),
  });
}
