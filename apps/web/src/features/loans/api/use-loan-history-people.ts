import type { LoanHistoryPeopleView } from "@app/shared";

import { LoanHistoryPeopleViewSchema } from "@app/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import type { LoanHistoryControllerPeopleParams } from "@/shared/api/generated/model";

import { loanHistoryControllerPeople } from "@/shared/api/generated/endpoints/loans/loans";

import { loanKeys } from "./loan-keys";

type UseLoanHistoryPeopleOptions = {
  enabled: boolean;
  params: LoanHistoryControllerPeopleParams;
};

export function useLoanHistoryPeople({ enabled, params }: UseLoanHistoryPeopleOptions) {
  return useQuery({
    enabled,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }): Promise<LoanHistoryPeopleView> =>
      LoanHistoryPeopleViewSchema.parse(await loanHistoryControllerPeople(params, { signal })),
    queryKey: loanKeys.history.people(params),
  });
}
