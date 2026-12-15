import type { CharacterFacetsView, Nullable } from "@app/shared";

import { hashKey } from "@tanstack/react-query";

import type { CharactersControllerFacetsParams } from "@/shared/api/generated/model";

import { useDebouncedValue } from "@/hooks/use-debounced-value";

import type {
  CharactersCatalogAdvancedFilters,
  CharactersCatalogState,
} from "../model/characters-catalog-query";

import { toCharactersCatalogFilterParams } from "../model/characters-catalog-query";
import { characterKeys } from "./character-keys";
import { useCharacterFacets } from "./use-character-facets";

const CATALOG_DRAFT_FACETS = {
  debounceMs: 300,
} as const;

type CatalogDraftFacets = {
  counts: CharacterFacetsView | undefined;
  countsPending: boolean;
};

type UseCatalogDraftFacetsInput = {
  draft: Nullable<CharactersCatalogAdvancedFilters>;
  state: CharactersCatalogState;
};

export function useCatalogDraftFacets({
  draft,
  state,
}: UseCatalogDraftFacetsInput): CatalogDraftFacets {
  const debouncedDraft = useDebouncedValue(draft, CATALOG_DRAFT_FACETS.debounceMs);
  const requestedParams = toCharactersCatalogFilterParams(
    debouncedDraft === null ? state : { ...state, ...debouncedDraft },
  );
  const facets = useCharacterFacets(requestedParams, { enabled: draft !== null });
  const countsKnown =
    draft !== null &&
    sameFacetsKey(requestedParams, toCharactersCatalogFilterParams({ ...state, ...draft })) &&
    facets.isSuccess &&
    !facets.isPlaceholderData;

  return {
    counts: countsKnown ? facets.data : undefined,
    countsPending: draft !== null && !countsKnown && !facets.isError,
  };
}

function sameFacetsKey(
  left: CharactersControllerFacetsParams,
  right: CharactersControllerFacetsParams,
): boolean {
  return hashKey(characterKeys.facets(left)) === hashKey(characterKeys.facets(right));
}
