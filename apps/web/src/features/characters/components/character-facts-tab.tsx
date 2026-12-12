"use client";

import type { BookCharacterView } from "@app/shared";

import { useTranslations } from "next-intl";

import { DetailSectionHeader } from "@/components/detail-section-header";
import { EmptyState } from "@/components/empty-state";

import { CharacterFactsList } from "./character-facts-list";

type CharacterFactsTabProps = {
  appearances: BookCharacterView[];
  characterId: string;
  onOpenBooks: () => void;
};

export function CharacterFactsTab({
  appearances,
  characterId,
  onOpenBooks,
}: CharacterFactsTabProps) {
  const t = useTranslations("characters.facts.noAppearances");
  const tHub = useTranslations("characters.page.hub");

  if (appearances.length === 0) {
    return (
      <section className="flex flex-col gap-4">
        <DetailSectionHeader title={tHub("factsHeading")} />
        <EmptyState
          onPrimary={onOpenBooks}
          state={{
            desc: t("description"),
            illu: "empty-library",
            primary: { icon: "book", label: t("action") },
            title: t("title"),
          }}
        />
      </section>
    );
  }

  return <CharacterFactsList appearances={appearances} characterId={characterId} />;
}
