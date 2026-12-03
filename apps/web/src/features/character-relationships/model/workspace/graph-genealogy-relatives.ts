import type { GraphNeighborGroup } from "./graph-neighbor-groups";
import type { TreeEdgeEntry } from "./graph-tree-scene";

import { toGraphNeighborGroups } from "./graph-neighbor-groups";
import { toGraphNeighborTreeRole } from "./graph-neighbor-role";

export type GenealogyRelative = {
  entries: readonly TreeEdgeEntry[];
  otherId: string;
};

export type GenealogyRelativeGroup = GraphNeighborGroup<GenealogyRelative>;

export function toGenealogyRelativeGroups({
  characterId,
  entries,
  nameOf,
}: {
  characterId: string;
  entries: readonly TreeEdgeEntry[];
  nameOf: (id: string) => string;
}): GenealogyRelativeGroup[] {
  const entriesByOther = new Map<string, TreeEdgeEntry[]>();
  for (const entry of entries) {
    const { source, target } = entry.edge;
    if (source !== characterId && target !== characterId) continue;
    const otherId = source === characterId ? target : source;
    if (otherId === characterId) continue;
    entriesByOther.set(otherId, [...(entriesByOther.get(otherId) ?? []), entry]);
  }
  return toGraphNeighborGroups({
    items: [...entriesByOther].map(([otherId, list]): GenealogyRelative => ({
      entries: list,
      otherId,
    })),
    nameOf,
    otherIdOf: (relative) => relative.otherId,
    rolesOf: (relative) =>
      relative.entries.map((entry) => toGraphNeighborTreeRole({ entry, selectedId: characterId })),
  });
}
