import type {
  BookCharacterView,
  CharacterDetailsView,
  CharacterRevealFieldKey,
  Nullable,
} from "@app/shared";

import { assertNever } from "@/lib/assert-never";

import { isFieldHidden } from "./character-spoiler";

export type BookOverrideField = Extract<
  CharacterRevealFieldKey,
  "displayName" | "portrait" | "speciesOverride"
>;

export type BookOverrideVisibility = "absent" | "hidden" | "shown";

type BookOverrideArgs = {
  appearance: BookCharacterView;
  character: CharacterDetailsView;
  field: BookOverrideField;
};

type BookOverrideComparison = "absent" | "differs" | "equal";

export function bookOverrideVisibilityOf({
  revealed,
  ...args
}: BookOverrideArgs & { revealed: boolean }): BookOverrideVisibility {
  if (isFieldHidden(args.appearance.hiddenFields, args.field)) return "hidden";
  const comparison = compareBookOverride(args);
  if (comparison === "differs") return "shown";
  return comparison === "equal" && revealed ? "shown" : "absent";
}

function compareBookOverride({
  appearance,
  character,
  field,
}: BookOverrideArgs): BookOverrideComparison {
  switch (field) {
    case "displayName":
      return compareValues({ book: appearance.displayName, general: character.name });
    case "portrait":
      return compareValues({
        book: appearance.portrait?.id ?? null,
        general: character.avatar?.id ?? null,
      });
    case "speciesOverride":
      return compareValues({
        book: appearance.speciesOverride?.id ?? null,
        general: character.species?.id ?? null,
      });
    default:
      return assertNever(field);
  }
}

function compareValues({
  book,
  general,
}: {
  book: Nullable<string>;
  general: Nullable<string>;
}): BookOverrideComparison {
  if (book === null) return "absent";
  return book === general ? "equal" : "differs";
}
