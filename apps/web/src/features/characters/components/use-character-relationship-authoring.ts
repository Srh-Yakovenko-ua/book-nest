"use client";

import type { BookCharacterView, CharacterDetailsView, Nullable } from "@app/shared";
import type { RefObject } from "react";

import type { CharacterRelationshipScope } from "@/features/character-relationships";

import { useRelationshipListAuthoring } from "@/features/character-relationships";

import type { CharacterDetailsMode } from "../model/character-details-context";

export function useCharacterRelationshipAuthoring({
  appearance,
  appearances,
  character,
  fallbackFocusRef,
  mode,
}: {
  appearance: BookCharacterView | undefined;
  appearances: readonly BookCharacterView[];
  character: CharacterDetailsView;
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
  mode: CharacterDetailsMode;
}) {
  const scope = {
    characterId: character.id,
    contextBookId: mode.kind === "book" ? mode.bookId : null,
    kind: "character",
  } satisfies CharacterRelationshipScope;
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

  return { authoring, bookOptions, scope };
}
