"use client";

import { useTranslations } from "next-intl";

import type { CollectionLoadingAnnouncer } from "@/lib/collection-results";

import { CharacterCardSkeleton } from "./character-card-skeleton";

const SKELETON_COUNT = 6;

export const CHARACTERS_ROSTER_GRID = "grid grid-cols-1 gap-4 @2xl/roster:grid-cols-2";

export function CharactersRosterSkeleton({
  loadingAnnouncer,
}: {
  loadingAnnouncer: CollectionLoadingAnnouncer;
}) {
  const t = useTranslations("characters.states");
  const announcesLoading = loadingAnnouncer === "content";

  return (
    <div aria-busy className="@container/roster" role={announcesLoading ? "status" : undefined}>
      {announcesLoading ? <span className="sr-only">{t("loading")}</span> : null}
      <div className={CHARACTERS_ROSTER_GRID}>
        {Array.from({ length: SKELETON_COUNT }, (_, index) => (
          <CharacterCardSkeleton key={index} />
        ))}
      </div>
    </div>
  );
}
