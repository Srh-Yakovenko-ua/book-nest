"use client";

import type { NetworkUnfilteredScope } from "../../model/workspace/graph-network-scope";
import type {
  GraphReaderKey,
  GraphWorkspaceSceneRequest,
} from "../../model/workspace/graph-workspace-request";

import { useGraphWorkspaceScene } from "../../api/use-graph-workspace-queries";
import { toNetworkUnfilteredScope } from "../../model/workspace/graph-network-scope";

const NETWORK_UNFILTERED_REQUEST: GraphWorkspaceSceneRequest = {
  filters: { categories: [], types: [] },
  kind: "network",
};

export function useGraphNetworkUnfilteredScope({
  bookId,
  isEnabled,
  reader,
}: {
  bookId: string;
  isEnabled: boolean;
  reader: GraphReaderKey;
}): NetworkUnfilteredScope {
  const query = useGraphWorkspaceScene({
    bookId,
    reader,
    request: isEnabled ? NETWORK_UNFILTERED_REQUEST : null,
  });
  if (!isEnabled) return { kind: "pending" };
  return toNetworkUnfilteredScope({
    data: query.data,
    isError: query.isError,
    isRefreshing: query.isFetching,
    isSettled: (query.isSuccess || query.isRefetchError) && !query.isPlaceholderData,
    retry: () => void query.refetch(),
  });
}
