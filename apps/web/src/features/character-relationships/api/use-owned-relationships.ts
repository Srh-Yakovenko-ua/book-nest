import {
  CHARACTER_RELATIONSHIP_LIST_LIMITS,
  LIST_PAGE_SIZE_MAX,
  type Nullable,
  type PaginatedOwnedCharacterRelationshipsView,
  PaginatedOwnedCharacterRelationshipsViewSchema,
  type RelationshipIdentity,
} from "@app/shared";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";

import { characterRelationshipsControllerListOwned } from "@/shared/api/generated/endpoints/character-relationships/character-relationships";

import type {
  OwnedRelationshipAnchor,
  OwnedRelationshipsFilter,
} from "../model/relationship-owner";

import {
  findOwnedRelationshipDuplicate,
  toOwnedDuplicateFilter,
  toOwnedRelationshipsFilter,
} from "../model/relationship-owner";
import { relationshipKeys } from "./relationship-keys";

const OWNED_RELATIONSHIPS = {
  firstPage: 1,
  gcTime: 0,
} as const;

export function useOwnedRelationshipDuplicateLookup() {
  const queryClient = useQueryClient();

  return async function findOwnedDuplicateId(
    identity: RelationshipIdentity,
  ): Promise<Nullable<string>> {
    const filter = toOwnedDuplicateFilter(identity);
    const page = await queryClient.fetchQuery({
      gcTime: OWNED_RELATIONSHIPS.gcTime,
      queryFn: ({ signal }) =>
        fetchOwnedPage({
          filter,
          pageNumber: OWNED_RELATIONSHIPS.firstPage,
          pageSize: LIST_PAGE_SIZE_MAX,
          signal,
        }),
      queryKey: relationshipKeys.owned({ filter, purpose: "match" }),
      staleTime: 0,
    });
    return findOwnedRelationshipDuplicate({ identity, items: page.items })?.id ?? null;
  };
}

export function useOwnedRelationships(anchor: OwnedRelationshipAnchor) {
  const filter = toOwnedRelationshipsFilter(anchor);

  return useInfiniteQuery({
    gcTime: OWNED_RELATIONSHIPS.gcTime,
    getNextPageParam: (lastPage: PaginatedOwnedCharacterRelationshipsView) =>
      lastPage.page < lastPage.pagesCount ? lastPage.page + 1 : undefined,
    initialPageParam: OWNED_RELATIONSHIPS.firstPage,
    queryFn: ({ pageParam, signal }) =>
      fetchOwnedPage({
        filter,
        pageNumber: pageParam,
        pageSize: CHARACTER_RELATIONSHIP_LIST_LIMITS.pageSizeDefault,
        signal,
      }),
    queryKey: relationshipKeys.owned({ filter, purpose: "list" }),
  });
}

async function fetchOwnedPage({
  filter,
  pageNumber,
  pageSize,
  signal,
}: {
  filter: OwnedRelationshipsFilter;
  pageNumber: number;
  pageSize: number;
  signal: AbortSignal;
}): Promise<PaginatedOwnedCharacterRelationshipsView> {
  return PaginatedOwnedCharacterRelationshipsViewSchema.parse(
    await characterRelationshipsControllerListOwned(
      { ...filter, pageNumber, pageSize },
      { signal },
    ),
  );
}
