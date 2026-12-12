import type { CharacterRevealFieldKey, Nullable } from "@app/shared";

export type CharacterRevealScope = {
  contextBookId: Nullable<string>;
  revealedFields: ReadonlySet<CharacterRevealFieldKey>;
};

const GLOBAL_REVEAL_FIELD_KEYS: ReadonlySet<CharacterRevealFieldKey> =
  new Set<CharacterRevealFieldKey>(["forms", "globalAliases"]);

export function revealedFieldsForAppearance({
  bookId,
  scope,
}: {
  bookId: string;
  scope: CharacterRevealScope;
}): ReadonlySet<CharacterRevealFieldKey> {
  if (bookId === scope.contextBookId) {
    return scope.revealedFields;
  }
  return new Set([...scope.revealedFields].filter((field) => GLOBAL_REVEAL_FIELD_KEYS.has(field)));
}
