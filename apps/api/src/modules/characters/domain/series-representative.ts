import type { CharacterSummaryView, Nullable, SeriesCharactersSort } from "@app/shared";

import { isBefore } from "date-fns";

import { UKRAINIAN_COLLATION } from "../../../core/ukrainian-collation.js";
import { BOOK_CHARACTER_IMPORTANCE_RANK } from "./character-importance-order.js";

export type SeriesAppearanceLike = {
  bookId: string;
  characterId: string;
  createdAt: Date;
};

const SERIES_SUMMARY_COMPARATORS: Record<
  SeriesCharactersSort,
  (left: CharacterSummaryView, right: CharacterSummaryView) => number
> = {
  importance: (left, right) =>
    BOOK_CHARACTER_IMPORTANCE_RANK[left.importance] -
      BOOK_CHARACTER_IMPORTANCE_RANK[right.importance] ||
    UKRAINIAN_COLLATION.compare(left.name, right.name),
  name: (left, right) => UKRAINIAN_COLLATION.compare(left.name, right.name),
};

export function pickSeriesRepresentatives<Appearance extends SeriesAppearanceLike>({
  appearances,
  contextBookId,
  partNumberByBookId,
}: {
  appearances: Appearance[];
  contextBookId: string | undefined;
  partNumberByBookId: Map<string, Nullable<number>>;
}): Appearance[] {
  const byCharacter = new Map<string, Appearance>();
  for (const appearance of appearances) {
    const current = byCharacter.get(appearance.characterId);
    if (current === undefined) {
      byCharacter.set(appearance.characterId, appearance);
      continue;
    }
    byCharacter.set(
      appearance.characterId,
      chooseSeriesRepresentative({
        candidate: appearance,
        contextBookId,
        current,
        partNumberByBookId,
      }),
    );
  }
  return [...byCharacter.values()];
}

export function sortSeriesSummaries({
  sort,
  summaries,
}: {
  sort: SeriesCharactersSort;
  summaries: CharacterSummaryView[];
}): CharacterSummaryView[] {
  return [...summaries].sort(SERIES_SUMMARY_COMPARATORS[sort]);
}

function chooseSeriesRepresentative<Appearance extends SeriesAppearanceLike>({
  candidate,
  contextBookId,
  current,
  partNumberByBookId,
}: {
  candidate: Appearance;
  contextBookId: string | undefined;
  current: Appearance;
  partNumberByBookId: Map<string, Nullable<number>>;
}): Appearance {
  if (contextBookId !== undefined) {
    if (candidate.bookId === contextBookId) {
      return candidate;
    }
    if (current.bookId === contextBookId) {
      return current;
    }
  }
  const byPartNumber = comparePartNumberDesc(
    partNumberByBookId.get(candidate.bookId) ?? null,
    partNumberByBookId.get(current.bookId) ?? null,
  );
  if (byPartNumber !== 0) {
    return byPartNumber < 0 ? candidate : current;
  }
  return isBefore(candidate.createdAt, current.createdAt) ? current : candidate;
}

function comparePartNumberDesc(left: Nullable<number>, right: Nullable<number>): number {
  if (left === right) {
    return 0;
  }
  if (left === null) {
    return 1;
  }
  if (right === null) {
    return -1;
  }
  return right - left;
}
