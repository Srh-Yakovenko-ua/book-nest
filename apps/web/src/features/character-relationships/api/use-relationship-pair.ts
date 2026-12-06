import {
  type CharacterRelationshipListItemView,
  LIST_PAGE_SIZE_MAX,
  type Nullable,
  type PaginatedCharacterRelationshipListView,
  PaginatedCharacterRelationshipListViewSchema,
} from "@app/shared";
import { skipToken, useQuery } from "@tanstack/react-query";

import type { CharacterRelationshipsControllerListParams } from "@/shared/api/generated/model";

import { characterRelationshipsControllerList } from "@/shared/api/generated/endpoints/character-relationships/character-relationships";

import { relationshipKeys } from "./relationship-keys";

export type RelationshipPairIds = {
  participantAId: string;
  participantBId: string;
};

type PairPageParams = Omit<CharacterRelationshipsControllerListParams, "pageNumber" | "pageSize">;

const FIRST_PAGE_NUMBER = 1;

export function useRelationshipPair(pair: Nullable<RelationshipPairIds>) {
  return useQuery({
    queryFn:
      pair === null
        ? skipToken
        : ({ signal }) =>
            fetchAllPairRelationships({
              params: {
                otherCharacterId: pair.participantBId,
                scope: "character",
                scopeId: pair.participantAId,
              },
              signal,
            }),
    queryKey: relationshipKeys.pair({
      participantAId: pair?.participantAId ?? null,
      participantBId: pair?.participantBId ?? null,
    }),
  });
}

async function fetchAllPairRelationships({
  params,
  signal,
}: {
  params: PairPageParams;
  signal: AbortSignal;
}): Promise<CharacterRelationshipListItemView[]> {
  const firstPage = await fetchPairPage({ pageNumber: FIRST_PAGE_NUMBER, params, signal });
  const remainingPageNumbers = Array.from(
    { length: Math.max(firstPage.pagesCount - FIRST_PAGE_NUMBER, 0) },
    (_, index) => FIRST_PAGE_NUMBER + index + 1,
  );
  const remainingPages = await Promise.all(
    remainingPageNumbers.map((pageNumber) => fetchPairPage({ pageNumber, params, signal })),
  );
  return [firstPage, ...remainingPages].flatMap((page) => page.items);
}

async function fetchPairPage({
  pageNumber,
  params,
  signal,
}: {
  pageNumber: number;
  params: PairPageParams;
  signal: AbortSignal;
}): Promise<PaginatedCharacterRelationshipListView> {
  return PaginatedCharacterRelationshipListViewSchema.parse(
    await characterRelationshipsControllerList(
      { ...params, pageNumber, pageSize: LIST_PAGE_SIZE_MAX },
      { signal },
    ),
  );
}
