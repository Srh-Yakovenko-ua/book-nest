import { assertNever } from "@/lib/assert-never";

import type { GraphConnection } from "./graph-connections";
import type { GraphPersonLines } from "./graph-workspace-params";

export function toGraphPersonLineConnections({
  connections,
  lines,
  skeletonPairIds,
}: {
  connections: readonly GraphConnection[];
  lines: GraphPersonLines;
  skeletonPairIds: ReadonlySet<string>;
}): readonly GraphConnection[] {
  switch (lines) {
    case "all":
      return connections;
    case "primary":
      return connections.filter((connection) => skeletonPairIds.has(connection.id));
    default:
      return assertNever(lines);
  }
}
