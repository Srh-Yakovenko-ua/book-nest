import type { Nullable } from "@app/shared";

import { assertNever } from "@/lib/assert-never";

export const CHARACTER_DETAILS_TABS = [
  "overview",
  "facts",
  "relationships",
  "books",
  "notes",
] as const;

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
  | { bookId?: string; tab: "books" }
  | { factBookId?: string; tab: "facts" }
  | { noteBook?: string; tab: "notes" }
  | { relContext?: string; tab: "relationships" };

type CharacterDetailsRouteArgs = CharacterDetailsTarget & { characterId: string };

type TargetParam = {
  key: string;
  value: string;
};

type TargetParamCandidate = {
  key: string;
  value: string | undefined;
};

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
  if (args.tab !== undefined && args.tab !== CHARACTER_DETAILS_TAB_DEFAULT) {
    search.set(CHARACTER_DETAILS_PARAMS.tab, args.tab);
  }
  const param = targetParamOf(args);
  if (param !== null) search.set(param.key, param.value);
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

function paramOf({ key, value }: TargetParamCandidate): Nullable<TargetParam> {
  return value === undefined ? null : { key, value };
}

function queryStringOf(search: URLSearchParams): string {
  const query = search.toString();
  return query.length === 0 ? "" : `?${query}`;
}

function targetParamOf(target: CharacterDetailsTarget): Nullable<TargetParam> {
  switch (target.tab) {
    case "books":
      return paramOf({ key: CHARACTER_DETAILS_PARAMS.bookId, value: target.bookId });
    case CHARACTER_DETAILS_TAB_DEFAULT:
    case undefined:
      return null;
    case "facts":
      return paramOf({ key: CHARACTER_DETAILS_PARAMS.factBookId, value: target.factBookId });
    case "notes":
      return paramOf({ key: CHARACTER_DETAILS_PARAMS.noteBook, value: target.noteBook });
    case "relationships":
      return paramOf({ key: CHARACTER_DETAILS_PARAMS.relContext, value: target.relContext });
    default:
      return assertNever(target);
  }
}
