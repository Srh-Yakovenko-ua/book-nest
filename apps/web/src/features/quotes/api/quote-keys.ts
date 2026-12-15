import type { QuotesFacetsParams, QuotesListParams } from "../model/quotes-query";

const QUOTES_ROOT = "/api/quotes";
const QUOTES_FACETS = "facets";

export const quoteKeys = {
  facets: (params: QuotesFacetsParams) => [QUOTES_ROOT, QUOTES_FACETS, params] as const,
  facetsRoot: [QUOTES_ROOT, QUOTES_FACETS] as const,
  list: (params: QuotesListParams) => [QUOTES_ROOT, "list", params] as const,
  overview: [QUOTES_ROOT, "overview"] as const,
  root: [QUOTES_ROOT] as const,
  summary: [QUOTES_ROOT, "summary"] as const,
};
