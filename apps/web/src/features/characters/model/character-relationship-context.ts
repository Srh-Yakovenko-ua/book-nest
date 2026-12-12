import type { BookCharacterView, Nullable } from "@app/shared";

export type CharacterRelationshipContext =
  { appearance: BookCharacterView; kind: "book" } | { kind: "global" } | { kind: "unknown" };

export function relationshipContextBookIdOf(
  context: CharacterRelationshipContext,
): Nullable<string> {
  return context.kind === "book" ? context.appearance.bookId : null;
}

export function resolveCharacterRelationshipContext({
  appearances,
  relContext,
}: {
  appearances: readonly BookCharacterView[];
  relContext: Nullable<string>;
}): CharacterRelationshipContext {
  if (relContext === null) return { kind: "global" };
  const appearance = appearances.find((entry) => entry.bookId === relContext);
  return appearance === undefined ? { kind: "unknown" } : { appearance, kind: "book" };
}
