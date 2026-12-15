import type { QuotesFacetsView } from "@app/shared";

import { useQueryClient } from "@tanstack/react-query";
import { compareDesc } from "date-fns";

import type { FacetOption } from "@/components/facet-multiselect";

import { quoteKeys } from "./quote-keys";

type QuotesFacetsStableOptions = {
  authors: FacetOption[];
  books: FacetOption[];
};

export function useQuotesFacetsStableOptions(): QuotesFacetsStableOptions {
  const queryClient = useQueryClient();
  const cached = queryClient
    .getQueryCache()
    .findAll({ queryKey: quoteKeys.facetsRoot })
    .sort((left, right) => compareDesc(left.state.dataUpdatedAt, right.state.dataUpdatedAt))
    .flatMap(({ queryKey }) => {
      const data = queryClient.getQueryData<QuotesFacetsView>(queryKey);
      return data === undefined ? [] : [data];
    });

  return {
    authors: labelsOf(
      cached.flatMap((facets) => facets.authors.map(({ id, name }) => ({ id, label: name }))),
    ),
    books: labelsOf(
      cached.flatMap((facets) => facets.books.map(({ id, title }) => ({ id, label: title }))),
    ),
  };
}

function labelsOf(entries: readonly { id: string; label: string }[]): FacetOption[] {
  const labelByValue = new Map<string, string>();
  for (const { id, label } of entries) {
    if (!labelByValue.has(id)) labelByValue.set(id, label);
  }
  return [...labelByValue].map(([value, label]) => ({ label, value }));
}
