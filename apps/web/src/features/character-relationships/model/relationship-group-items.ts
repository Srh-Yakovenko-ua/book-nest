import type {
  CharacterRelationshipGroupView,
  PaginatedCharacterRelationshipGroupsView,
} from "@app/shared";
import type { InfiniteData } from "@tanstack/react-query";

type RelationshipGroupPages = InfiniteData<PaginatedCharacterRelationshipGroupsView, number>;

type RelationshipGroupsResult = {
  groups: CharacterRelationshipGroupView[];
  relationshipCount: number;
  totalCount: number;
};

export function toRelationshipGroupsResult(data: RelationshipGroupPages): RelationshipGroupsResult {
  const seenCounterpartIds = new Set<string>();
  const groups = data.pages
    .flatMap((page) => page.items)
    .filter((group) => {
      const isDuplicate = seenCounterpartIds.has(group.counterpart.id);
      seenCounterpartIds.add(group.counterpart.id);
      return !isDuplicate;
    });
  const latestPage = data.pages.at(-1);

  return {
    groups,
    relationshipCount:
      latestPage?.relationshipCount ??
      groups.reduce((count, group) => count + group.relationships.length, 0),
    totalCount: latestPage?.totalCount ?? groups.length,
  };
}
