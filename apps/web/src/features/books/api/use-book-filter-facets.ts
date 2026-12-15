"use client";

import type { BookFacetScope, BookFacetsView } from "@app/shared";

import { useState } from "react";

import type { FacetOption, FacetOptionsStatus } from "@/components/facet-multiselect";

import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { facetOptionsStatus } from "@/lib/filters/facet-options";

import type { LibraryPublisherContext } from "../model/library-query";

import { useBookFacets } from "./use-book-facets";

type BookFilterFacets = {
  authorName: (id: string) => string | undefined;
  authorOptions: FacetOption[];
  genreOptions: FacetOption[];
  isSearching: boolean;
  retry: () => void;
  searchAuthors: (term: string) => void;
  status: FacetOptionsStatus;
};

const BOOK_FILTER_FACETS = {
  authorSearchDebounceMs: 250,
} as const;

export function useBookFilterFacets(
  scope: BookFacetScope,
  context?: LibraryPublisherContext,
): BookFilterFacets {
  const [authorTerm, setAuthorTerm] = useState("");
  const debouncedAuthorTerm = useDebouncedValue(
    authorTerm,
    BOOK_FILTER_FACETS.authorSearchDebounceMs,
  );
  const facets = useBookFacets(scope, debouncedAuthorTerm, context);
  const scopeFacets = useBookFacets(scope, "", context);

  return {
    authorName: (id) =>
      authorNameIn({ facets: scopeFacets.data, id }) ?? authorNameIn({ facets: facets.data, id }),
    authorOptions: (facets.data?.authors ?? []).map((author) => ({
      count: author.count,
      label: author.name,
      value: author.id,
    })),
    genreOptions: (facets.data?.genres ?? []).map((genre) => ({
      count: genre.count,
      label: genre.name,
      value: genre.key,
    })),
    isSearching: facets.isFetching,
    retry: () => void facets.refetch(),
    searchAuthors: setAuthorTerm,
    status: facetOptionsStatus(facets),
  };
}

function authorNameIn({
  facets,
  id,
}: {
  facets: BookFacetsView | undefined;
  id: string;
}): string | undefined {
  return facets?.authors.find((author) => author.id === id)?.name;
}
