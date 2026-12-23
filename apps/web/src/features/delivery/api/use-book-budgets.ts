import type { BookBudgetOverview, Currency, SaveBookBudgetsInput } from "@app/shared";

import { BookBudgetOverviewSchema } from "@app/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  bookBudgetsControllerCancelScheduled,
  bookBudgetsControllerCancelScheduledStop,
  bookBudgetsControllerOverview,
  bookBudgetsControllerSave,
} from "@/shared/api/generated/endpoints/book-budgets/book-budgets";

import { deliveryKeys } from "./delivery-keys";

export function useBookBudgets() {
  return useQuery({
    queryFn: async ({ signal }): Promise<BookBudgetOverview> =>
      BookBudgetOverviewSchema.parse(await bookBudgetsControllerOverview({ signal })),
    queryKey: deliveryKeys.budgets,
  });
}

export function useCancelScheduledBudget() {
  const sync = useBudgetSync();

  return useMutation({
    mutationFn: async (currency: Currency): Promise<BookBudgetOverview> =>
      BookBudgetOverviewSchema.parse(await bookBudgetsControllerCancelScheduled(currency)),
    onSuccess: sync,
  });
}

export function useCancelScheduledBudgetStop() {
  const sync = useBudgetSync();

  return useMutation({
    mutationFn: async (currency: Currency): Promise<BookBudgetOverview> =>
      BookBudgetOverviewSchema.parse(await bookBudgetsControllerCancelScheduledStop(currency)),
    onSuccess: sync,
  });
}

export function useConfirmBookBudgets() {
  const sync = useBudgetSync();

  return async (isSaved: (overview: BookBudgetOverview) => boolean): Promise<boolean> => {
    const overview = BookBudgetOverviewSchema.parse(await bookBudgetsControllerOverview());
    if (!isSaved(overview)) return false;
    sync(overview);
    return true;
  };
}

export function useSaveBookBudgets() {
  const sync = useBudgetSync();

  return useMutation({
    mutationFn: async (input: SaveBookBudgetsInput): Promise<BookBudgetOverview> =>
      BookBudgetOverviewSchema.parse(await bookBudgetsControllerSave(input)),
    onSuccess: sync,
  });
}

function useBudgetSync() {
  const queryClient = useQueryClient();
  return (overview: BookBudgetOverview) => {
    queryClient.setQueryData(deliveryKeys.budgets, overview);
  };
}
