export type GraphPairHeadingKey = "connection" | "connections";

export function toGraphPairHeadingKey(edgeCount: number): GraphPairHeadingKey {
  return edgeCount > 1 ? "connections" : "connection";
}
