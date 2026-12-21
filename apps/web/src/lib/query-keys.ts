import type { QueryClient, QueryKey } from "@tanstack/react-query";

import { notifyManager, partialMatchKey } from "@tanstack/react-query";

import { RetiredEntityError } from "@/lib/retired-entity-error";

export type QueryKeyMatcher = (query: { queryKey: QueryKey }) => boolean;

type ApiRoot = `/api/${string}`;

export function canonicalIdSet(ids: readonly string[]): string[] {
  return [...new Set(ids)].sort();
}

export function matchesAnyKeyPrefix(...prefixes: readonly QueryKey[]): QueryKeyMatcher {
  return ({ queryKey }) => prefixes.some((prefix) => partialMatchKey(queryKey, prefix));
}

export function matchesApiRoot(root: ApiRoot): QueryKeyMatcher {
  return ({ queryKey }) => {
    const [head] = queryKey;
    return typeof head === "string" && (head === root || head.startsWith(`${root}/`));
  };
}

export function retireQueries(queryClient: QueryClient, matches: QueryKeyMatcher): void {
  queryClient.removeQueries({
    predicate: (query) => matches(query) && query.getObserversCount() === 0,
  });
  void queryClient.cancelQueries({ predicate: matches });
  notifyManager.batch(() => {
    for (const query of queryClient.getQueryCache().findAll({ predicate: matches })) {
      query.setState({
        data: undefined,
        dataUpdatedAt: 0,
        error: new RetiredEntityError(),
        fetchStatus: "idle",
        isInvalidated: true,
        status: "error",
      });
    }
  });
}
