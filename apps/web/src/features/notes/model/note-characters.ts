import type { NoteBookPreview, NoteCharacterView, NoteView, Nullable } from "@app/shared";

export type NoteCharacterContext = {
  character: NoteCharacterOption;
  scope: NoteCharacterScope;
};

export type NoteCharacterOption = {
  avatarUrl: Nullable<string>;
  id: string;
  name: string;
};

export type NoteCharacterScope =
  { book: NoteBookPreview; kind: "book" } | { books: readonly NoteBookPreview[]; kind: "global" };

export const NOTE_CHARACTER_CHIPS = {
  narrowLimit: 2,
  wideLimit: 3,
} as const;

const NOTE_CHARACTER_PROFILE = {
  notesTab: "notes",
  section: "/characters",
} as const;

export function linkedCharacterIds(note: NoteView): string[] {
  return note.characters.map(({ characterId }) => characterId);
}

export function noteCharacterHref({
  bookId,
  characterId,
  tab,
}: {
  bookId: string;
  characterId: string;
  tab?: "notes";
}): string {
  const search = new URLSearchParams({ bookId });
  if (tab !== undefined) search.set("tab", NOTE_CHARACTER_PROFILE.notesTab);
  return `${NOTE_CHARACTER_PROFILE.section}/${characterId}?${search.toString()}`;
}

export function noteCharacterOption(view: NoteCharacterView): NoteCharacterOption {
  return {
    avatarUrl: (view.portrait ?? view.avatar)?.urls.thumb ?? null,
    id: view.characterId,
    name: view.displayName ?? view.name,
  };
}

export function sameCharacterSet(left: readonly string[], right: readonly string[]): boolean {
  const rightIds = new Set(right);
  return left.length === rightIds.size && left.every((id) => rightIds.has(id));
}
