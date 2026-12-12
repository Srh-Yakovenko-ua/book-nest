"use client";

import type { BookCharacterView } from "@app/shared";

import { useTranslations } from "next-intl";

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

  if (appearances.length === 0) {
    return (
      <EmptyState
        onPrimary={onOpenBooks}
        state={{
          desc: t("description"),
          illu: "empty-library",
          primary: { icon: "book", label: t("action") },
          title: t("title"),
        }}
      />
    );
  }

  return <CharacterFactsList appearances={appearances} characterId={characterId} />;
}
