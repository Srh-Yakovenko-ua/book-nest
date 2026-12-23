import type { Nullable } from "@app/shared";
import type { Path } from "react-hook-form";

import type { CharacterEditScope, CharacterEditValues } from "./character-edit-form";

const PATH_BY_API_FIELD = {
  book: {
    appearanceNotes: "book.appearanceNotes",
    description: "book.description",
    displayName: "book.displayName",
    firstAppearanceChapter: "book.firstAppearanceChapter",
    firstAppearanceNote: "book.firstAppearanceNote",
    firstAppearancePage: "book.firstAppearancePage",
    statusCustomText: "book.statusCustomText",
  },
  global: {
    customGender: "global.customGender",
    name: "global.name",
    neutralDescription: "global.neutralDescription",
    pronouns: "global.pronouns",
  },
} as const satisfies Record<CharacterEditScope, Record<string, Path<CharacterEditValues>>>;

const ALIAS_NAME_FIELD = /^aliases\.(\d+)\.name$/;

export function characterEditFieldPathOf({
  field,
  scope,
}: {
  field: string;
  scope: CharacterEditScope;
}): Nullable<Path<CharacterEditValues>> {
  const aliasIndex = ALIAS_NAME_FIELD.exec(field)?.[1];
  if (aliasIndex !== undefined) return `${scope}.aliases.${Number(aliasIndex)}.name`;
  const paths: Record<string, Path<CharacterEditValues>> = PATH_BY_API_FIELD[scope];
  return Object.hasOwn(paths, field) ? (paths[field] ?? null) : null;
}
