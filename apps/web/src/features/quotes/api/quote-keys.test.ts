import { describe, expect, it } from "vitest";

import type { QuotesListParams } from "../model/quotes-query";

import { quoteKeys, sharesQuotesBookScope, sharesQuotesHiddenSearch } from "./quote-keys";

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

describe("sharesQuotesHiddenSearch", () => {
  const SEARCH_LIST: QuotesListParams = { ...BOOK_LIST, q: "страх" };
  const HIDDEN_SEARCH_LIST: QuotesListParams = { ...SEARCH_LIST, includeHiddenSearch: "true" };

  it("keeps two lists apart when only the opt-in differs", () => {
    expect(quoteKeys.list(HIDDEN_SEARCH_LIST)).not.toStrictEqual(quoteKeys.list(SEARCH_LIST));
    expect(quoteKeys.facets({ includeHiddenSearch: "true", q: "страх" })).not.toStrictEqual(
      quoteKeys.facets({ q: "страх" }),
    );
  });

  it("lets a list without the opt-in reuse a previous list without it", () => {
    expect(
      sharesQuotesHiddenSearch({
        next: { author: ["author-1"], q: "страх" },
        previous: quoteKeys.list(SEARCH_LIST),
      }),
    ).toBe(true);
  });

  it("never reuses opted-in results once the opt-in is dropped", () => {
    expect(
      sharesQuotesHiddenSearch({ next: SEARCH_LIST, previous: quoteKeys.list(HIDDEN_SEARCH_LIST) }),
    ).toBe(false);
  });

  it("never reuses protected results under a newly applied opt-in", () => {
    expect(
      sharesQuotesHiddenSearch({ next: HIDDEN_SEARCH_LIST, previous: quoteKeys.list(SEARCH_LIST) }),
    ).toBe(false);
  });

  it("refuses a missing previous key", () => {
    expect(sharesQuotesHiddenSearch({ next: SEARCH_LIST, previous: undefined })).toBe(false);
  });
});
