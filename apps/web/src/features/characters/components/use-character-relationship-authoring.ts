"use client";

import type { BookCharacterView, CharacterDetailsView, Nullable } from "@app/shared";
import type { RefObject } from "react";

import type { CharacterRelationshipScope } from "@/features/character-relationships";

import { useRelationshipListAuthoring } from "@/features/character-relationships";

export function useCharacterRelationshipAuthoring({
  appearance,
  appearances,
  character,
  fallbackFocusRef,
  scope,
}: {
  appearance: BookCharacterView | undefined;
  appearances: readonly BookCharacterView[];
  character: CharacterDetailsView;
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
  scope: CharacterRelationshipScope;
}) {
  const bookOptions = appearances.map((entry) => ({ id: entry.bookId, title: entry.book.title }));
  const authoring = useRelationshipListAuthoring({
    bookOptions,
    fallbackFocusRef,
    focusCharacter: {
      avatarUrl: (appearance?.portrait ?? character.avatar)?.urls.thumb ?? null,
      gender: character.gender,
      id: character.id,
      name: appearance?.displayName ?? character.name,
    },
    scope,
  });

  return { authoring, bookOptions };
}
