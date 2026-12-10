import type { Nullable } from "@app/shared";

import type { CharacterFactsScope } from "./character-keys";
import type { useCharacterFactsInfinite } from "./use-character-facts-infinite";

export type CharacterFactsQuery = ReturnType<typeof useCharacterFactsInfinite>;

export type CharacterFactsSummary =
  { facts: CharacterFactsQuery; kind: "book"; scope: CharacterFactsScope } | { kind: "global" };

export function factsTotalOf(summary: CharacterFactsSummary): Nullable<number> {
  if (summary.kind === "global") return null;
  return summary.facts.data?.pages[0]?.totalCount ?? null;
}
