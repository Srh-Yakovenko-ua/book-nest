import type { BookCharacterView, CharacterDetailsView, Nullable } from "@app/shared";

import { isFieldHidden } from "./character-spoiler";

export type CharacterHeroDescription =
  { kind: "book"; text: string } | { kind: "neutral"; text: string };

export function heroDescriptionOf({
  appearance,
  character,
  isBookDescriptionRevealed,
}: {
  appearance: BookCharacterView | undefined;
  character: CharacterDetailsView;
  isBookDescriptionRevealed: boolean;
}): Nullable<CharacterHeroDescription> {
  const neutral = character.neutralDescription?.trim() ?? "";
  if (neutral.length > 0) return { kind: "neutral", text: neutral };
  if (appearance === undefined || isBookDescriptionRevealed) return null;
  if (isFieldHidden(appearance.hiddenFields, "description")) return null;
  const book = appearance.description?.trim() ?? "";
  return book.length === 0 ? null : { kind: "book", text: book };
}
