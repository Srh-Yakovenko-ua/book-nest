import type { TreeEdgeEntry, TreeOptionKey } from "./graph-tree-scene";

const GENEALOGY_RELATIVE_GROUPS = ["parents", "children", "partners", "siblings", "other"] as const;

export type GenealogyRelative = {
  entries: readonly TreeEdgeEntry[];
  otherId: string;
};

export type GenealogyRelativeGroup = {
  key: GenealogyRelativeGroupKey;
  relatives: readonly GenealogyRelative[];
};

type GenealogyRelativeGroupKey = (typeof GENEALOGY_RELATIVE_GROUPS)[number];

const AUXILIARY_GROUP = {
  distant: "other",
  exUnions: "partners",
  guardians: "other",
  marriages: "partners",
  siblings: "siblings",
} as const satisfies Record<TreeOptionKey, GenealogyRelativeGroupKey>;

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
  const relatives = [...entriesByOther].map(([otherId, list]) => ({
    entries: list,
    group: toRelativeGroup({ characterId, entries: list }),
    otherId,
  }));
  return GENEALOGY_RELATIVE_GROUPS.flatMap((key): GenealogyRelativeGroup[] => {
    const members = relatives
      .filter((relative) => relative.group === key)
      .sort(
        (left, right) =>
          nameOf(left.otherId).localeCompare(nameOf(right.otherId), undefined, {
            sensitivity: "base",
          }) || left.otherId.localeCompare(right.otherId),
      );
    if (members.length === 0) return [];
    return [
      {
        key,
        relatives: members.map(({ entries: list, otherId }) => ({ entries: list, otherId })),
      },
    ];
  });
}

function toEntryGroup({
  characterId,
  entry,
}: {
  characterId: string;
  entry: TreeEdgeEntry;
}): GenealogyRelativeGroupKey {
  if (entry.kind === "lineage") return entry.childId === characterId ? "parents" : "children";
  if (entry.kind === "conflict") return "other";
  return AUXILIARY_GROUP[entry.group];
}

function toRelativeGroup({
  characterId,
  entries,
}: {
  characterId: string;
  entries: readonly TreeEdgeEntry[];
}): GenealogyRelativeGroupKey {
  const groups = new Set(entries.map((entry) => toEntryGroup({ characterId, entry })));
  return GENEALOGY_RELATIVE_GROUPS.find((key) => groups.has(key)) ?? "other";
}
