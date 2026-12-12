"use client";

import { useTranslations } from "next-intl";

import { CharacterCardSkeleton } from "./character-card-skeleton";

const SKELETON_COUNT = 6;

export const CHARACTERS_ROSTER_GRID = "grid grid-cols-1 gap-4 @2xl/roster:grid-cols-2";

export function CharactersRosterSkeleton() {
  const t = useTranslations("characters.states");

  return (
    <div aria-busy className="@container/roster" role="status">
      <span className="sr-only">{t("loading")}</span>
      <div className={CHARACTERS_ROSTER_GRID}>
        {Array.from({ length: SKELETON_COUNT }, (_, index) => (
          <CharacterCardSkeleton key={index} />
        ))}
      </div>
    </div>
  );
}
