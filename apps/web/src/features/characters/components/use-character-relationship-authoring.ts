"use client";

import type { BookCharacterView, CharacterDetailsView, Nullable } from "@app/shared";
import type { RefObject } from "react";

import type { CharacterRelationshipScope } from "@/features/character-relationships";

import { useRelationshipListAuthoring } from "@/features/character-relationships";

export function useCharacterRelationshipAuthoring({
  appearances,
  character,
  fallbackFocusRef,
  scope,
}: {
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
      avatarUrl: character.avatar?.urls.thumb ?? null,
      gender: character.gender,
      id: character.id,
      name: character.name,
    },
    scope,
  });

  return { authoring, bookOptions };
}
