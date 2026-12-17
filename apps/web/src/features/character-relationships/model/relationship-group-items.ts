import type {
  CharacterRelationshipGroupView,
  Nullable,
  PaginatedCharacterRelationshipGroupsView,
  RelationshipCategoryCounts,
} from "@app/shared";
import type { InfiniteData } from "@tanstack/react-query";

type RelationshipGroupPages = InfiniteData<PaginatedCharacterRelationshipGroupsView, number>;

type RelationshipGroupsResult = {
  categoryCounts: Nullable<RelationshipCategoryCounts>;
  groups: CharacterRelationshipGroupView[];
  pageCount: number;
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
    categoryCounts: latestPage?.categoryCounts ?? null,
    groups,
    pageCount: data.pages.length,
    relationshipCount:
      latestPage?.relationshipCount ??
      groups.reduce((count, group) => count + group.relationships.length, 0),
    totalCount: latestPage?.totalCount ?? groups.length,
  };
}
