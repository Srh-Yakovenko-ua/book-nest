import type { QueryKey } from "@tanstack/react-query";

import { z } from "zod";

import type { QuotesFacetsParams, QuotesListParams } from "../model/quotes-query";

const QUOTES_ROOT = "/api/quotes";
export const QUOTE_WRITES = [QUOTES_ROOT, "write"] as const;
const QUOTES_FACETS = "facets";
const QUOTES_LIST = "list";
const QUOTES_KEY_PARAMS_INDEX = 2;

const QuotesBookScopeSchema = z.object({ book: z.array(z.string()).optional() });

const QuotesHiddenSearchSchema = z.object({ includeHiddenSearch: z.literal("true").optional() });

export const quoteKeys = {
  facets: (params: QuotesFacetsParams) => [QUOTES_ROOT, QUOTES_FACETS, params] as const,
  facetsRoot: [QUOTES_ROOT, QUOTES_FACETS] as const,
  list: (params: QuotesListParams) => [QUOTES_ROOT, QUOTES_LIST, params] as const,
  overview: [QUOTES_ROOT, "overview"] as const,
  root: [QUOTES_ROOT] as const,
  summary: [QUOTES_ROOT, "summary"] as const,
};

export function sharesQuotesBookScope({
  next,
  previous,
}: {
  next: QuotesListParams;
  previous: QueryKey | undefined;
}): boolean {
  if (previous === undefined || previous[1] !== QUOTES_LIST) return false;
  const parsed = QuotesBookScopeSchema.safeParse(previous[QUOTES_KEY_PARAMS_INDEX]);
  if (!parsed.success) return false;
  return (parsed.data.book ?? []).join(",") === (next.book ?? []).join(",");
}

export function sharesQuotesHiddenSearch({
  next,
  previous,
}: {
  next: QuotesFacetsParams;
  previous: QueryKey | undefined;
}): boolean {
  if (previous === undefined) return false;
  const parsed = QuotesHiddenSearchSchema.safeParse(previous[QUOTES_KEY_PARAMS_INDEX]);
  return parsed.success && parsed.data.includeHiddenSearch === next.includeHiddenSearch;
}
