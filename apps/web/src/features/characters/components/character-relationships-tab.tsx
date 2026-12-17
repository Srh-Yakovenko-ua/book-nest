"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import type {
  CharacterRelationshipScope,
  RelationshipListAuthoringActions,
} from "@/features/character-relationships";

import { CharacterRelationshipGroups } from "@/features/character-relationships";

import type { CharacterBookContext } from "../model/character-book-context";

import { contextBookIdOf } from "../model/character-book-context";
import { CharacterBookContextSelect } from "./character-book-context-select";
import { CharacterContextRecovery } from "./character-context-recovery";

type CharacterRelationshipsTabProps = {
  actions: RelationshipListAuthoringActions;
  bookOptions: readonly { id: string; title: string }[];
  characterTotal: Nullable<number>;
  context: CharacterBookContext;
  onRecover: () => void;
  onSelectBook: (bookId: Nullable<string>) => void;
  scope: CharacterRelationshipScope;
  unfilteredTotal: Nullable<number>;
};

export function CharacterRelationshipsTab({
  actions,
  bookOptions,
  characterTotal,
  context,
  onRecover,
  onSelectBook,
  scope,
  unfilteredTotal,
}: CharacterRelationshipsTabProps) {
  const t = useTranslations("relationships.groups");

  if (context.kind === "unavailable") {
    return <CharacterContextRecovery heading={t("heading")} onShowAllBooks={onRecover} />;
  }

  return (
    <CharacterRelationshipGroups
      bookOptions={bookOptions}
      characterTotal={characterTotal}
      contextControl={
        <CharacterBookContextSelect
          allowsGlobal
          books={bookOptions}
          onChange={onSelectBook}
          selectedBookId={contextBookIdOf(context)}
        />
      }
      onShowAllBooks={() => onSelectBook(null)}
      scope={scope}
      unfilteredTotal={unfilteredTotal}
      {...actions}
    />
  );
}
