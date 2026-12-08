import {
  CHARACTER_RELATIONSHIP_LIST_LIMITS,
  type PaginatedCharacterRelationshipGroupsView,
  PaginatedCharacterRelationshipGroupsViewSchema,
} from "@app/shared";
import { useInfiniteQuery } from "@tanstack/react-query";

import { characterRelationshipsControllerListGroups } from "@/shared/api/generated/endpoints/character-relationships/character-relationships";

import type { RelationshipListCriteria } from "../model/relationship-list-query";
import type { CharacterRelationshipScope } from "../model/relationship-scope";

import { toRelationshipGroupsResult } from "../model/relationship-group-items";
import { toRelationshipScopeKey } from "../model/relationship-scope";
import { relationshipKeys } from "./relationship-keys";

export function useRelationshipGroups({
  criteria,
  scope,
}: {
  criteria: RelationshipListCriteria;
  scope: CharacterRelationshipScope;
}) {
  const { characterId, contextBookId } = scope;

  return useInfiniteQuery({
    getNextPageParam: (lastPage: PaginatedCharacterRelationshipGroupsView) =>
      lastPage.page < lastPage.pagesCount ? lastPage.page + 1 : undefined,
    initialPageParam: 1,
    queryFn: async ({ pageParam, signal }): Promise<PaginatedCharacterRelationshipGroupsView> =>
      PaginatedCharacterRelationshipGroupsViewSchema.parse(
        await characterRelationshipsControllerListGroups(
          {
            characterId,
            ...(contextBookId === null ? {} : { contextBookId }),
            ...criteria,
            pageNumber: pageParam,
            pageSize: CHARACTER_RELATIONSHIP_LIST_LIMITS.pageSizeDefault,
          },
          { signal },
        ),
      ),
    queryKey: relationshipKeys.groups({ criteria, scopeKey: toRelationshipScopeKey(scope) }),
    select: toRelationshipGroupsResult,
  });
}
