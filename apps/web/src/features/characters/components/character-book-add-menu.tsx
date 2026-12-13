"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";
import { useRef } from "react";

import type { NoteCharacterContext } from "@/features/notes";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useCharacterNoteCreateDialog } from "@/features/notes";
import { Link } from "@/i18n/navigation";
import { assertNever } from "@/lib/assert-never";

import type { CharacterFactBook } from "../model/character-fact-books";

import { useBookCharacterSummary } from "../api/use-book-character-summary";
import { RELATIONSHIP_PARTICIPANTS_MIN } from "../model/book-characters-availability";
import { getBookCharactersPath } from "../model/character-routes";
import { useCharacterFactCreateDialog } from "./use-character-fact-create-dialog";

type AddedContent = "fact" | "note" | "relationship";

type CharacterBookAddMenuProps = {
  book: CharacterFactBook;
  characterId: string;
  className?: string;
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
  noteContext: NoteCharacterContext;
  onAddRelationship: () => void;
};

export function CharacterBookAddMenu({
  book,
  characterId,
  className,
  fallbackFocusRef,
  noteContext,
  onAddRelationship,
}: CharacterBookAddMenuProps) {
  const t = useTranslations("characters.page.hub.books.add");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const chosenContentRef = useRef<Nullable<AddedContent>>(null);
  const bookCharacters = useBookCharacterSummary(book.id, {});
  const factDialog = useCharacterFactCreateDialog({
    books: { book, kind: "fixed" },
    characterId,
    fallbackFocusRef,
  });
  const noteDialog = useCharacterNoteCreateDialog({
    bookId: book.id,
    context: noteContext,
    fallbackFocusRef,
  });
  const needsAnotherCharacter =
    bookCharacters.isSuccess &&
    bookCharacters.data.totalVisibleCharacters < RELATIONSHIP_PARTICIPANTS_MIN;

  function choose(content: AddedContent) {
    chosenContentRef.current = content;
  }

  function openChosenForm(event: Event) {
    const content = chosenContentRef.current;
    if (content === null) return;
    chosenContentRef.current = null;
    event.preventDefault();
    triggerRef.current?.focus({ preventScroll: true });
    openForm(content);
  }

  function openForm(content: AddedContent) {
    switch (content) {
      case "fact":
        factDialog.open(triggerRef.current);
        return;
      case "note":
        noteDialog.open(triggerRef.current);
        return;
      case "relationship":
        onAddRelationship();
        return;
      default:
        assertNever(content);
    }
  }

  return (
    <>
      <DropdownMenu
        onOpenChange={(open) => {
          if (open) chosenContentRef.current = null;
        }}
      >
        <DropdownMenuTrigger asChild>
          <Button className={className} ref={triggerRef} variant="outline">
            <UiIcon name="plus" size={16} />
            {t("action")}
            <UiIcon name="chevron-down" size={16} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60" onCloseAutoFocus={openChosenForm}>
          <DropdownMenuItem onSelect={() => choose("fact")}>
            <UiIcon className="text-icon" name="note" size={16} />
            {t("fact")}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => choose("note")}>
            <UiIcon className="text-icon" name="file-text" size={16} />
            {t("note")}
          </DropdownMenuItem>
          {needsAnotherCharacter ? (
            <UnavailableRelationshipItem bookId={book.id} />
          ) : (
            <DropdownMenuItem onSelect={() => choose("relationship")}>
              <UiIcon className="text-icon" name="users-round" size={16} />
              {t("relationship")}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {factDialog.dialog}
      {noteDialog.dialog}
    </>
  );
}

function UnavailableRelationshipItem({ bookId }: { bookId: string }) {
  const t = useTranslations("characters.page.hub.books.add");
  const tGuided = useTranslations("relationships.workspace.guided");

  return (
    <DropdownMenuItem asChild className="items-start">
      <Link href={getBookCharactersPath(bookId)}>
        <UiIcon className="mt-0.5 text-icon" name="users-round" size={16} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span>{t("relationship")}</span>
          <span className="text-xs leading-snug text-muted-foreground">
            {t("needsAnotherCharacter")}
          </span>
          <span className="text-xs font-medium text-brand">{tGuided("toCharacters")}</span>
        </span>
      </Link>
    </DropdownMenuItem>
  );
}
