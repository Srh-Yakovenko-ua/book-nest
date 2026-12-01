import type { CharacterRelationshipPathView } from "@app/shared";

import type { GraphWorkspaceParams, GraphWorkspaceView } from "./graph-workspace-params";

const GRAPH_PATH_SEARCH = {
  minCharacters: 2,
} as const;

export type GraphPathEndpointKey = "from" | "to";

export type GraphPathSearchMode = "auto" | "manual";

export type GraphPathStatus =
  | { emptyField: GraphPathEndpointKey; kind: "partial" }
  | { kind: "endpointError" }
  | { kind: "error" }
  | { kind: "found"; path: CharacterRelationshipPathView }
  | { kind: "limited" }
  | { kind: "loading" }
  | { kind: "notFound" }
  | { kind: "ready" }
  | { kind: "same" }
  | { kind: "start" }
  | { kind: "tooFew" }
  | { kind: "unavailable" }
  | { kind: "unknown" };

type GraphPathEndpointQuery = GraphPathQueryState & {
  data: undefined | { kind: "unavailable" | "valid" };
};

type GraphPathQueryState = {
  isError: boolean;
  isFetching: boolean;
};

type GraphPathResultQuery = GraphPathQueryState & {
  data: CharacterRelationshipPathView | undefined;
};

type GraphPathStatusInput = {
  endpoints: Record<GraphPathEndpointKey, GraphPathEndpointQuery>;
  isSubmitted: boolean;
  params: Pick<GraphWorkspaceParams, GraphPathEndpointKey>;
  path: GraphPathResultQuery;
  visibleCharacters?: number;
};

export function toGraphPathSearchMode(view: GraphWorkspaceView): GraphPathSearchMode {
  return view === "network" ? "manual" : "auto";
}

export function toGraphPathStatus({
  endpoints,
  isSubmitted,
  params,
  path,
  visibleCharacters = GRAPH_PATH_SEARCH.minCharacters,
}: GraphPathStatusInput): GraphPathStatus {
  const hasEmptyField = params.from === null || params.to === null;
  if (hasEmptyField && visibleCharacters < GRAPH_PATH_SEARCH.minCharacters) {
    return { kind: "tooFew" };
  }
  if (params.from === null && params.to === null) return { kind: "start" };
  if (params.from === params.to) return { kind: "same" };
  const failedEndpoints = [endpoints.from, endpoints.to].filter((endpoint) => endpoint.isError);
  if (failedEndpoints.some((endpoint) => !endpoint.isFetching)) return { kind: "endpointError" };
  const endpointKinds = [endpoints.from.data?.kind, endpoints.to.data?.kind];
  if (endpointKinds.includes("unavailable")) return { kind: "unavailable" };
  if (params.from === null) return { emptyField: "from", kind: "partial" };
  if (params.to === null) return { emptyField: "to", kind: "partial" };
  if (!isSubmitted) return { kind: "ready" };
  if (failedEndpoints.length > 0 || endpointKinds.includes(undefined)) return { kind: "loading" };
  if (path.isError) return path.isFetching ? { kind: "loading" } : { kind: "error" };
  if (path.data === undefined) return { kind: "loading" };
  if (path.data.found) return { kind: "found", path: path.data };
  if (path.data.searchLimited === true) return { kind: "limited" };
  return path.data.searchLimited === false ? { kind: "notFound" } : { kind: "unknown" };
}
