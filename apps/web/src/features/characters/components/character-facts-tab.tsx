"use client";

import type { BookCharacterView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import { DetailSectionHeader } from "@/components/detail-section-header";
import { EmptyState } from "@/components/empty-state";

import type { CharacterBookContext } from "../model/character-book-context";

import { CharacterContextRecovery } from "./character-context-recovery";
import { CharacterFactsList } from "./character-facts-list";

type CharacterFactsTabProps = {
  appearances: BookCharacterView[];
  characterId: string;
  characterTotal: Nullable<number>;
  context: CharacterBookContext;
  onOpenBooks: () => void;
  onRecover: () => void;
  onSelectBook: (bookId: Nullable<string>) => void;
  unfilteredTotal: Nullable<number>;
};

export function CharacterFactsTab({
  appearances,
  characterId,
  characterTotal,
  context,
  onOpenBooks,
  onRecover,
  onSelectBook,
  unfilteredTotal,
}: CharacterFactsTabProps) {
  const t = useTranslations("characters.facts.noAppearances");
  const tHub = useTranslations("characters.page.hub");

  if (context.kind === "unavailable") {
    return <CharacterContextRecovery heading={tHub("factsHeading")} onShowAllBooks={onRecover} />;
  }

  if (context.kind === "unlinked") {
    return (
      <section className="flex flex-col gap-4">
        <DetailSectionHeader title={tHub("factsHeading")} />
        <EmptyState
          onPrimary={onOpenBooks}
          place="section"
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

  return (
    <CharacterFactsList
      appearances={appearances}
      characterId={characterId}
      characterTotal={characterTotal}
      context={context}
      onSelectBook={onSelectBook}
      unfilteredTotal={unfilteredTotal}
    />
  );
}
