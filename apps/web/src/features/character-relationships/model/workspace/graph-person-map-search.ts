import type { Nullable } from "@app/shared";

import { normalizeGenealogyQuery, rankGenealogyName } from "./graph-genealogy-navigation";

export type GraphPersonMapSearchCandidate = {
  hop: Nullable<number>;
  id: string;
  isRoot: boolean;
  name: string;
};

const MAP_SEARCH = {
  exactRank: 0,
  locale: "uk",
} as const;

export function toGraphPersonMapSearchResults<T extends GraphPersonMapSearchCandidate>({
  candidates,
  query,
}: {
  candidates: readonly T[];
  query: string;
}): T[] {
  const needle = normalizeGenealogyQuery(query);
  return candidates
    .flatMap((candidate) => {
      const rank = rankCandidate({ name: normalizeGenealogyQuery(candidate.name), needle });
      return Number.isFinite(rank) ? [{ candidate, rank }] : [];
    })
    .sort(
      (left, right) =>
        left.rank - right.rank ||
        left.candidate.name.localeCompare(right.candidate.name, MAP_SEARCH.locale) ||
        left.candidate.id.localeCompare(right.candidate.id),
    )
    .map(({ candidate }) => candidate);
}

function rankCandidate({ name, needle }: { name: string; needle: string }): number {
  if (needle.length > 0 && name === needle) return MAP_SEARCH.exactRank;
  return MAP_SEARCH.exactRank + 1 + rankGenealogyName({ name, needle });
}
