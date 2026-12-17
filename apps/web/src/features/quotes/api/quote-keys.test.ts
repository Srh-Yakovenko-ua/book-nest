import { describe, expect, it } from "vitest";

import type { QuotesListParams } from "../model/quotes-query";

import { quoteKeys, sharesQuotesBookScope } from "./quote-keys";

const BOOK_LIST: QuotesListParams = {
  book: ["book-1"],
  filter: "all",
  pageSize: 20,
  sort: "newest",
};

describe("sharesQuotesBookScope", () => {
  it("lets new criteria of the same book reuse the previous quotes", () => {
    expect(
      sharesQuotesBookScope({
        next: { ...BOOK_LIST, filter: "favorites", q: "страх" },
        previous: quoteKeys.list(BOOK_LIST),
      }),
    ).toBe(true);
  });

  it("never hands one book's quotes to another book", () => {
    expect(
      sharesQuotesBookScope({
        next: { ...BOOK_LIST, book: ["book-2"] },
        previous: quoteKeys.list(BOOK_LIST),
      }),
    ).toBe(false);
  });

  it("refuses a previous key that is not a quotes list", () => {
    expect(sharesQuotesBookScope({ next: BOOK_LIST, previous: quoteKeys.summary })).toBe(false);
    expect(sharesQuotesBookScope({ next: BOOK_LIST, previous: undefined })).toBe(false);
  });
});
