import { RELATIONSHIP_LIST_DEFAULT_CRITERIA } from "../model/relationship-list-query";
import { useRelationshipList } from "./use-relationship-list";

export function useBookHasRelationships({ bookId, enabled }: { bookId: string; enabled: boolean }) {
  const { data, errorUpdateCount, isFetching, isLoadingError, refetch } = useRelationshipList({
    criteria: RELATIONSHIP_LIST_DEFAULT_CRITERIA,
    enabled,
    scope: { bookId, kind: "book" },
  });

  return {
    errorUpdateCount,
    hasRelationships: data === undefined ? undefined : data.totalCount > 0,
    isFetching,
    isLoadingError,
    refetch,
  };
}
