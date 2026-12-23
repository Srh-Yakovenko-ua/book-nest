import type { Nullable, QuoteView } from "@app/shared";

import { PaginatedQuotesSchema } from "@app/shared";

import { quotesControllerList } from "@/shared/api/generated/endpoints/quotes/quotes";

const FRESH_QUOTE_PAGE_SIZE = 100;

export async function readFreshQuote({
  bookId,
  pageNumber = 1,
  quoteId,
}: {
  bookId: string;
  pageNumber?: number;
  quoteId: string;
}): Promise<Nullable<QuoteView>> {
  const { items, pagesCount } = PaginatedQuotesSchema.parse(
    await quotesControllerList({ bookId, pageNumber, pageSize: FRESH_QUOTE_PAGE_SIZE }),
  );
  const found = items.find(({ id }) => id === quoteId);
  if (found !== undefined) return found;
  if (pageNumber >= pagesCount) return null;
  return readFreshQuote({ bookId, pageNumber: pageNumber + 1, quoteId });
}
