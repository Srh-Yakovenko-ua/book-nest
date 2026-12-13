import type { Nullable } from "@app/shared";

import type { BookTabScrollMemory } from "@/hooks/use-book-tab-scroll-anchor";

import { createBookTabScrollMemory } from "@/hooks/use-book-tab-scroll-anchor";

import type { CharacterBooksFocus } from "./character-books-tab";

export type CharacterBooksListMemory = {
  forget: () => void;
  hasPosition: () => boolean;
  remember: () => void;
  requestFocus: (request: Nullable<CharacterBooksFocus>) => void;
  scroll: BookTabScrollMemory;
  takeFocusRequest: () => Nullable<CharacterBooksFocus>;
};

export function createCharacterBooksListMemory(): CharacterBooksListMemory {
  const scroll = createBookTabScrollMemory();
  let focusRequest: Nullable<CharacterBooksFocus> = null;

  return {
    forget: () => {
      focusRequest = null;
      scroll.anchorRef.current = null;
    },
    hasPosition: () => scroll.anchorRef.current !== null,
    remember: () => {
      if (scroll.readerRef.current !== null) scroll.capture();
    },
    requestFocus: (request) => {
      focusRequest = request;
    },
    scroll,
    takeFocusRequest: () => {
      const request = focusRequest;
      focusRequest = null;
      return request;
    },
  };
}
