import {
  CHARACTER_RELATIONSHIP_LIST_LIMITS,
  type PaginatedCharacterRelationshipListView,
  PaginatedCharacterRelationshipListViewSchema,
} from "@app/shared";
import { type DefaultError, useInfiniteQuery } from "@tanstack/react-query";

import { characterRelationshipsControllerList } from "@/shared/api/generated/endpoints/character-relationships/character-relationships";

import type { RelationshipListCriteria } from "../model/relationship-list-query";
import type { RelationshipScope, RelationshipScopeKey } from "../model/relationship-scope";

import { toRelationshipListResult } from "../model/relationship-list-items";
import { toRelationshipScopeKey, toRelationshipScopeParams } from "../model/relationship-scope";
import { relationshipKeys } from "./relationship-keys";

type RelationshipListKey = ReturnType<typeof relationshipKeys.list>;

export function useRelationshipList({
  criteria,
  enabled = true,
  scope,
}: {
  criteria: RelationshipListCriteria;
  enabled?: boolean;
  scope: RelationshipScope;
}) {
  const scopeParams = toRelationshipScopeParams(scope);
  const scopeKey = toRelationshipScopeKey(scope);

  return useInfiniteQuery<
    PaginatedCharacterRelationshipListView,
    DefaultError,
    ReturnType<typeof toRelationshipListResult>,
    RelationshipListKey,
    number
  >({
    enabled,
    getNextPageParam: (lastPage) =>
      lastPage.page < lastPage.pagesCount ? lastPage.page + 1 : undefined,
    initialPageParam: 1,
    placeholderData: (previousData, previousQuery) =>
      previousQuery !== undefined &&
      sharesReaderScope({ next: scopeKey, previous: previousQuery.queryKey[2] })
        ? previousData
        : undefined,
    queryFn: async ({ pageParam, signal }) =>
      PaginatedCharacterRelationshipListViewSchema.parse(
        await characterRelationshipsControllerList(
          {
            ...scopeParams,
            ...criteria,
            pageNumber: pageParam,
            pageSize: CHARACTER_RELATIONSHIP_LIST_LIMITS.pageSizeDefault,
          },
          { signal },
        ),
      ),
    queryKey: relationshipKeys.list({ criteria, scopeKey }),
    select: toRelationshipListResult,
  });
}

function sharesReaderScope({
  next,
  previous,
}: {
  next: RelationshipScopeKey;
  previous: RelationshipScopeKey;
}): boolean {
  return (
    previous.kind === next.kind &&
    previous.scopeId === next.scopeId &&
    previous.contextBookId === next.contextBookId
  );
}
