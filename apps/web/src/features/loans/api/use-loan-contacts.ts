import type { LoanContactListItemView, LoanContactsView } from "@app/shared";

import { LoanContactsViewSchema } from "@app/shared";
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";

import type { ResolvedContentState } from "@/lib/content-state";

import { resolveContentState, toContentRequest } from "@/lib/content-state";
import { loanContactsControllerList } from "@/shared/api/generated/endpoints/loans/loans";
import { LoanContactsControllerListStatus } from "@/shared/api/generated/model";

import { loanKeys } from "./loan-keys";

const LOAN_CONTACTS_SEARCH_PAGE_SIZE = 20;

type LoanContactsSearchOptions = {
  fetchNextPage: () => void;
  items: LoanContactListItemView[];
  retry: () => void;
  state: ResolvedContentState;
};

export function useLoanContacts(search: string): LoanContactsSearchOptions {
  const trimmed = search.trim();

  const query = useInfiniteQuery({
    getNextPageParam: (lastPage: LoanContactsView) =>
      lastPage.page < lastPage.pagesCount ? lastPage.page + 1 : undefined,
    initialPageParam: 1,
    placeholderData: keepPreviousData,
    queryFn: async ({ pageParam, signal }): Promise<LoanContactsView> => {
      const response = await loanContactsControllerList(
        {
          pageNumber: pageParam,
          pageSize: LOAN_CONTACTS_SEARCH_PAGE_SIZE,
          search: trimmed.length > 0 ? trimmed : undefined,
          status: LoanContactsControllerListStatus.active,
        },
        { signal },
      );
      return LoanContactsViewSchema.parse(response);
    },
    queryKey: loanKeys.contacts.search(trimmed),
  });

  const items = query.data?.pages.flatMap((page) => page.items);
  const state = resolveContentState({
    base: "unknown",
    criteria: { hasFilters: false, hasSearch: trimmed.length > 0 },
    loadedCount: items?.length,
    pageCount: query.data?.pages.length,
    request: toContentRequest(query),
  });

  return {
    fetchNextPage: () => {
      if (state.activity.canLoadMore) void query.fetchNextPage();
    },
    items: items ?? [],
    retry: () => {
      void query.refetch();
    },
    state,
  };
}
