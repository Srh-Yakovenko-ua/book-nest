import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { booksControllerPurchaseStores } from "@/shared/api/generated/endpoints/books/books";

import { bookKeys } from "./book-keys";

const RECENT_STORES_LIMIT = 8;

export function useRecentStores() {
  return useQuery({
    queryFn: async ({ signal }): Promise<string[]> => {
      const response = await booksControllerPurchaseStores(
        { limit: RECENT_STORES_LIMIT },
        { signal },
      );
      return z.array(z.string()).parse(response);
    },
    queryKey: bookKeys.purchaseStores,
  });
}
