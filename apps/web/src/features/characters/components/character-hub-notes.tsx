"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useId } from "react";

import type { CharacterNotesTabScope, NoteCharacterContext } from "@/features/notes";

import { DetailSectionHeader } from "@/components/detail-section-header";
import { EmptyState } from "@/components/empty-state";
import { CharacterNotesTab, noteCharacterContextForBook } from "@/features/notes";
import { assertNever } from "@/lib/assert-never";

import type { CharacterNotesBookContext } from "../model/character-book-context";

import { contextBookIdOf } from "../model/character-book-context";
import { CharacterBookContextSelect } from "./character-book-context-select";
import { CharacterContextRecovery } from "./character-context-recovery";

type AvailableNotesBookContext = Exclude<
  CharacterNotesBookContext,
  { kind: "unavailable" } | { kind: "unlinked" }
>;

type CharacterHubNotesProps = {
  bookContext: CharacterNotesBookContext;
  bookOptions: readonly { id: string; title: string }[];
  characterId: string;
  characterTotal: Nullable<number>;
  noteContext: Nullable<NoteCharacterContext>;
  onOpenBooks: () => void;
  onRecover: () => void;
  onSelectBook: (bookId: Nullable<string>) => void;
  unfilteredTotal: Nullable<number>;
};

export function CharacterHubNotes({
  bookContext,
  bookOptions,
  characterId,
  characterTotal,
  noteContext,
  onOpenBooks,
  onRecover,
  onSelectBook,
  unfilteredTotal,
}: CharacterHubNotesProps) {
  const t = useTranslations("notes.characterTab");
  const allowsGlobal = bookOptions.length > 1;

  if (bookContext.kind === "unavailable") {
    return <CharacterContextRecovery heading={t("title")} onShowAllBooks={onRecover} />;
  }
  if (bookContext.kind === "unlinked" || noteContext === null) {
    return <CharacterNotesUnlinked onOpenBooks={onOpenBooks} />;
  }

  return (
    <CharacterNotesTab
      characterTotal={characterTotal}
      context={noteCharacterContextForBook({
        bookId: contextBookIdOf(bookContext),
        context: noteContext,
      })}
      contextControl={
        <CharacterBookContextSelect
          allowsGlobal={allowsGlobal}
          books={bookOptions}
          onChange={onSelectBook}
          selectedBookId={contextBookIdOf(bookContext)}
          subsetLabel={
            bookContext.kind === "subset"
              ? t("selectedBooks.label", { count: bookContext.appearances.length })
              : undefined
          }
        />
      }
      onShowAllBooks={allowsGlobal ? () => onSelectBook(null) : null}
      scope={notesTabScopeOf({ bookContext, characterId })}
      unfilteredTotal={bookContext.kind === "subset" ? null : unfilteredTotal}
    />
  );
}

function CharacterNotesUnlinked({ onOpenBooks }: Pick<CharacterHubNotesProps, "onOpenBooks">) {
  const t = useTranslations("notes.characterTab");
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <DetailSectionHeader id={headingId} title={t("title")} />
      <EmptyState
        onPrimary={onOpenBooks}
        place="section"
        state={{
          desc: t("noBooks.description"),
          illu: "empty-library",
          primary: { icon: "book", label: t("noBooks.action") },
          title: t("noBooks.title"),
        }}
      />
    </section>
  );
}

function notesTabScopeOf({
  bookContext,
  characterId,
}: {
  bookContext: AvailableNotesBookContext;
  characterId: string;
}): CharacterNotesTabScope {
  switch (bookContext.kind) {
    case "book":
      return { bookId: bookContext.appearance.bookId, characterId, kind: "book" };
    case "global":
      return { characterId, kind: "global" };
    case "subset":
      return {
        bookIds: bookContext.appearances.map((appearance) => appearance.bookId),
        characterId,
        kind: "subset",
      };
    default:
      return assertNever(bookContext);
  }
}
