"use client";

import type { BookView, Nullable } from "@app/shared";
import type { ReactNode, RefObject } from "react";

import { useRef, useState } from "react";

import { focusedElement } from "@/features/character-relationships";
import { useRouter } from "@/i18n/navigation";

import { getCharacterDetailsPath, getCharacterEditPath } from "../model/character-routes";
import { toCharacterBookContext } from "../model/characters-roster-query";
import { AddCharacterDialog } from "./add-character-dialog";

type AddCharacterFlow = {
  dialog: ReactNode;
  openDialog: () => void;
};

export function useAddCharacterFlow({
  book,
  fallbackFocusRef,
}: {
  book: BookView;
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
}): AddCharacterFlow {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const openerRef = useRef<Nullable<HTMLElement>>(null);

  function openDialog() {
    openerRef.current = focusedElement();
    setOpen(true);
  }

  function returnFocus(event: Event) {
    const opener = openerRef.current;
    const focusTarget = opener?.isConnected ? opener : fallbackFocusRef.current;
    if (!focusTarget?.isConnected) return;
    event.preventDefault();
    focusTarget.focus({ preventScroll: true });
  }

  return {
    dialog: (
      <AddCharacterDialog
        book={book}
        bookContext={toCharacterBookContext(book)}
        onCloseAutoFocus={returnFocus}
        onOpenChange={setOpen}
        onOpenDetails={(characterId) =>
          router.push(getCharacterDetailsPath({ bookId: book.id, characterId, tab: "books" }))
        }
        onOpenEdit={(characterId) =>
          router.push(getCharacterEditPath({ bookId: book.id, characterId }))
        }
        open={open}
      />
    ),
    openDialog,
  };
}
