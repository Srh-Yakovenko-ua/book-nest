import type { GraphConnection } from "./graph-connections";
import type { GraphPresentationCharacter } from "./graph-workspace-presentation";

export type PersonPredecessors = ReadonlyMap<string, string>;

export type PersonSkeleton = {
  missingPredecessorIds: readonly string[];
  pairIds: ReadonlySet<string>;
  predecessorById: PersonPredecessors;
};

export type PersonSkeletonCharacter = Pick<GraphPresentationCharacter, "canExpand" | "hop">;

type PredecessorLink = { candidateId: string; pairId: string };

export const EMPTY_PERSON_PREDECESSORS: PersonPredecessors = new Map();

export function buildPersonSkeleton({
  characters,
  connections,
  previous,
  rootId,
}: {
  characters: ReadonlyMap<string, PersonSkeletonCharacter>;
  connections: readonly Pick<GraphConnection, "id" | "sourceId" | "targetId">[];
  previous: PersonPredecessors;
  rootId: string;
}): PersonSkeleton {
  const linksById = toPredecessorLinks(connections);
  const isValidPredecessor = ({ candidateId, id }: { candidateId: string; id: string }) => {
    const hop = characters.get(id)?.hop;
    const candidate = characters.get(candidateId);
    if (hop === null || hop === undefined || candidate === undefined) return false;
    const isCollapsedBranch = candidate.canExpand;
    return candidate.hop === hop - 1 && !isCollapsedBranch;
  };

  const predecessorById = new Map<string, string>();
  const pairIds = new Set<string>();
  const missingPredecessorIds: string[] = [];
  for (const id of [...characters.keys()].sort(compareIds)) {
    if (id === rootId) continue;
    const links = (linksById.get(id) ?? []).filter(({ candidateId }) =>
      isValidPredecessor({ candidateId, id }),
    );
    const kept = links.find(({ candidateId }) => candidateId === previous.get(id));
    const [chosen] = kept === undefined ? links.sort(compareLinks) : [kept];
    if (chosen === undefined) {
      missingPredecessorIds.push(id);
      continue;
    }
    predecessorById.set(id, chosen.candidateId);
    pairIds.add(chosen.pairId);
  }

  return { missingPredecessorIds, pairIds, predecessorById };
}

function compareIds(left: string, right: string): number {
  return Number(left > right) - Number(left < right);
}

function compareLinks(left: PredecessorLink, right: PredecessorLink): number {
  return compareIds(left.candidateId, right.candidateId) || compareIds(left.pairId, right.pairId);
}

function toPredecessorLinks(
  connections: readonly Pick<GraphConnection, "id" | "sourceId" | "targetId">[],
): ReadonlyMap<string, PredecessorLink[]> {
  const linksById = new Map<string, PredecessorLink[]>();
  const link = ({ candidateId, id, pairId }: PredecessorLink & { id: string }) => {
    linksById.set(id, [...(linksById.get(id) ?? []), { candidateId, pairId }]);
  };
  for (const connection of connections) {
    if (connection.sourceId === connection.targetId) continue;
    link({ candidateId: connection.targetId, id: connection.sourceId, pairId: connection.id });
    link({ candidateId: connection.sourceId, id: connection.targetId, pairId: connection.id });
  }
  return linksById;
}
