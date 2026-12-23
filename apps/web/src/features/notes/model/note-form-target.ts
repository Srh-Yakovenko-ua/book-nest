import type { NoteBookPreview, NoteEntityType, NoteView, Nullable } from "@app/shared";

import { assertNever } from "@/lib/assert-never";

import type { NoteCharacterOption } from "./note-characters";
import type { NoteEntityRef } from "./note-entity";

import { linkedCharacterIds } from "./note-characters";

export type NoteFormTarget =
  | { character?: NoteCharacterOption; entity: NoteEntityRef; mode: "preselected" }
  | { character?: NoteCharacterPick; entityType: NoteEntityType; mode: "pick" }
  | { context?: NoteFormEditContext; entity: NoteEntityRef; mode: "edit"; note: NoteView };

type NoteCharacterPick = {
  books: readonly NoteBookPreview[];
  character: NoteCharacterOption;
};

type NoteFormEditContext = {
  characterId: string;
  onLeave: () => void;
};

export function fixedCharacterOf(target: NoteFormTarget): NoteCharacterOption | undefined {
  switch (target.mode) {
    case "edit":
      return undefined;
    case "pick":
      return target.character?.character;
    case "preselected":
      return target.character;
    default:
      return assertNever(target);
  }
}

export function initialEntityOf(target: NoteFormTarget): Nullable<NoteEntityRef> {
  if (target.mode !== "pick") return target.entity;
  const [onlyBook, ...otherBooks] = target.character?.books ?? [];
  return onlyBook !== undefined && otherBooks.length === 0
    ? { book: onlyBook, type: "book" }
    : null;
}

export function leavesCharacterContext({
  after,
  characterId,
  note,
}: {
  after: readonly NoteCharacterOption[];
  characterId: string;
  note: NoteView;
}): boolean {
  return (
    linkedCharacterIds(note).includes(characterId) && !after.some(({ id }) => id === characterId)
  );
}
