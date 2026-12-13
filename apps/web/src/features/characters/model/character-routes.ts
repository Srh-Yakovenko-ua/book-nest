export const CHARACTER_DETAILS_TABS = [
  "overview",
  "facts",
  "relationships",
  "books",
  "notes",
] as const;

export const CHARACTER_SCOPED_TABS = [
  "facts",
  "relationships",
  "notes",
] as const satisfies readonly CharacterDetailsTab[];

export const CHARACTER_DETAILS_TAB_DEFAULT = "overview" satisfies CharacterDetailsTab;

export const CHARACTER_DETAILS_PARAMS = {
  bookId: "bookId",
  factBookId: "factBookId",
  impressions: "impressions",
  noteBook: "noteBook",
  noteSort: "noteSort",
  q: "q",
  relContext: "relContext",
  tab: "tab",
  view: "view",
} as const;

export type CharacterDetailsTab = (typeof CHARACTER_DETAILS_TABS)[number];

export type CharacterDetailsTarget =
  | { bookId?: never; tab?: typeof CHARACTER_DETAILS_TAB_DEFAULT }
  | { bookId?: string; tab: "books" };

export type CharacterScopedTab = (typeof CHARACTER_SCOPED_TABS)[number];

type CharacterDetailsRouteArgs = CharacterDetailsTarget & { characterId: string };

export function characterEditPathOf({
  characterId,
  search,
}: {
  characterId: string;
  search: URLSearchParams;
}): string {
  return `/characters/${characterId}/edit${queryStringOf(search)}`;
}

export function characterPathOf({
  characterId,
  search,
}: {
  characterId: string;
  search: URLSearchParams;
}): string {
  return `/characters/${characterId}${queryStringOf(search)}`;
}

export function getBookCharactersPath(bookId: string): string {
  return `/books/${bookId}?tab=characters`;
}

export function getCharacterDetailsPath(args: CharacterDetailsRouteArgs): string {
  const search = new URLSearchParams();
  if (args.tab === "books") {
    search.set(CHARACTER_DETAILS_PARAMS.tab, args.tab);
    if (args.bookId !== undefined) search.set(CHARACTER_DETAILS_PARAMS.bookId, args.bookId);
  }
  return characterPathOf({ characterId: args.characterId, search });
}

export function getCharacterEditPath({
  bookId,
  characterId,
}: {
  bookId?: string;
  characterId: string;
}): string {
  const search = new URLSearchParams(
    bookId === undefined ? {} : { [CHARACTER_DETAILS_PARAMS.bookId]: bookId },
  );
  return characterEditPathOf({ characterId, search });
}

function queryStringOf(search: URLSearchParams): string {
  const query = search.toString();
  return query.length === 0 ? "" : `?${query}`;
}
