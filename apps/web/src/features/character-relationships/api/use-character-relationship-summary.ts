import type { CharacterRelationshipScope } from "../model/relationship-scope";

import { RELATIONSHIP_LIST_DEFAULT_CRITERIA } from "../model/relationship-list-query";
import { useRelationshipGroups } from "./use-relationship-groups";

export type CharacterRelationshipSummaryQuery = ReturnType<typeof useCharacterRelationshipSummary>;

export function useCharacterRelationshipSummary(scope: CharacterRelationshipScope) {
  return useRelationshipGroups({ criteria: RELATIONSHIP_LIST_DEFAULT_CRITERIA, scope });
}
