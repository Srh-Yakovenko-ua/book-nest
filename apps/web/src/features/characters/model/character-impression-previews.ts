import type { BookCharacterView } from "@app/shared";

import { isFieldHidden } from "./character-spoiler";

export type CharacterImpressionPreview = {
  book: BookCharacterView["book"];
  bookId: string;
  text: string;
};

export const CHARACTER_IMPRESSION_PREVIEWS = {
  limit: 3,
} as const;

export function characterImpressionPreviewsOf(
  appearances: readonly BookCharacterView[],
): CharacterImpressionPreview[] {
  return appearances.flatMap(safePreviewOf).slice(0, CHARACTER_IMPRESSION_PREVIEWS.limit);
}

function safePreviewOf(appearance: BookCharacterView): CharacterImpressionPreview[] {
  if (isFieldHidden(appearance.hiddenFields, "personalImpression")) return [];
  if (appearance.personalImpressionIsSpoiler) return [];
  const text = appearance.personalImpression?.trim() ?? "";
  return text.length === 0 ? [] : [{ book: appearance.book, bookId: appearance.bookId, text }];
}
