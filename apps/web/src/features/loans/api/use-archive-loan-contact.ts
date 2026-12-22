import type { LoanContactView } from "@app/shared";

import { LoanContactViewSchema } from "@app/shared";
import { useMutation } from "@tanstack/react-query";

import { loanContactsControllerArchive } from "@/shared/api/generated/endpoints/loans/loans";

import { LOAN_WRITES } from "./loan-keys";
import { useLoanContactMutationSync } from "./use-loan-contact-sync";

export function useArchiveLoanContact() {
  const syncContact = useLoanContactMutationSync();

  return useMutation({
    mutationFn: async (contactId: string): Promise<LoanContactView> =>
      LoanContactViewSchema.parse(await loanContactsControllerArchive(contactId)),
    mutationKey: LOAN_WRITES,
    onSuccess: syncContact,
  });
}
