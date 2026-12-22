import type {
  BookCharacterRosterItem,
  NoteBookPreview,
  NoteCharacterView,
  NoteView,
  Nullable,
} from "@app/shared";

export type NoteCharacterContext = {
  character: NoteCharacterOption;
  scope: NoteCharacterScope;
};

export type NoteCharacterCounter = {
  hiddenCount: number;
  viewport: "every" | "narrow" | "wide";
};

export type NoteCharacterOption = {
  avatarUrl: Nullable<string>;
  distinction?: string;
  id: string;
  isUnavailable?: boolean;
  name: string;
};

export type NoteCharacterScope =
  { book: NoteBookPreview; kind: "book" } | { books: readonly NoteBookPreview[]; kind: "global" };

export const NOTE_CHARACTER_AVATARS = {
  narrowLimit: 3,
} as const;

const NOTE_CHARACTER_PROFILE = {
  bookParam: "noteBook",
  notesTab: "notes",
  section: "/characters",
  tabParam: "tab",
} as const;

export function hiddenCharacterCounters({
  limit,
  total,
}: {
  limit: number;
  total: number;
}): NoteCharacterCounter[] {
  const { narrowLimit } = NOTE_CHARACTER_AVATARS;
  const counters: NoteCharacterCounter[] =
    limit <= narrowLimit
      ? [{ hiddenCount: total - limit, viewport: "every" }]
      : [
          { hiddenCount: total - narrowLimit, viewport: "narrow" },
          { hiddenCount: total - limit, viewport: "wide" },
        ];
  return counters.filter(({ hiddenCount }) => hiddenCount > 0);
}

export function keepRosterCharacters({
  fixedCharacterId,
  roster,
  selected,
}: {
  fixedCharacterId: Nullable<string>;
  roster: readonly NoteCharacterOption[];
  selected: readonly NoteCharacterOption[];
}): NoteCharacterOption[] {
  const rosterById = new Map(roster.map((option) => [option.id, option]));
  return selected.flatMap((option) =>
    option.id === fixedCharacterId ? option : (rosterById.get(option.id) ?? []),
  );
}

export function linkedCharacterIds(note: NoteView): string[] {
  return note.characters.map(({ characterId }) => characterId);
}

export function markUnavailableCharacters({
  checkedIds,
  roster,
  selected,
}: {
  checkedIds: readonly string[];
  roster: readonly NoteCharacterOption[];
  selected: readonly NoteCharacterOption[];
}): NoteCharacterOption[] {
  const rosterById = new Map(roster.map((option) => [option.id, option]));
  return selected.map((option) => {
    if (!checkedIds.includes(option.id)) return option;
    const fresh = rosterById.get(option.id);
    return { ...option, ...fresh, isUnavailable: fresh === undefined };
  });
}

export function noteCharacterContextForBook({
  bookId,
  context,
}: {
  bookId: Nullable<string>;
  context: NoteCharacterContext;
}): NoteCharacterContext {
  if (bookId === null || context.scope.kind === "book") return context;
  const book = context.scope.books.find((candidate) => candidate.id === bookId);
  return book === undefined ? context : { ...context, scope: { book, kind: "book" } };
}

export function noteCharacterHref({
  bookId,
  characterId,
}: {
  bookId: string;
  characterId: string;
}): string {
  const search = new URLSearchParams([
    [NOTE_CHARACTER_PROFILE.tabParam, NOTE_CHARACTER_PROFILE.notesTab],
    [NOTE_CHARACTER_PROFILE.bookParam, bookId],
  ]);
  return `${NOTE_CHARACTER_PROFILE.section}/${characterId}?${search.toString()}`;
}

export function noteCharacterIdentity({ distinction, name }: NoteCharacterOption): string {
  return distinction === undefined ? name : `${name} (${distinction})`;
}

export function noteCharacterOption(view: NoteCharacterView): NoteCharacterOption {
  return {
    avatarUrl: (view.portrait ?? view.avatar)?.urls.thumb ?? null,
    id: view.characterId,
    name: view.displayName ?? view.name,
  };
}

export function noteCharacterOptionFromRoster(item: BookCharacterRosterItem): NoteCharacterOption {
  return {
    avatarUrl: (item.portrait ?? item.avatar)?.urls.thumb ?? null,
    id: item.characterId,
    name: item.displayName ?? item.name,
  };
}

export function sameCharacterSet(left: readonly string[], right: readonly string[]): boolean {
  const rightIds = new Set(right);
  return left.length === rightIds.size && left.every((id) => rightIds.has(id));
}
