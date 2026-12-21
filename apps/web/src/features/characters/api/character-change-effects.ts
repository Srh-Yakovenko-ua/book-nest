import type { QueryClient } from "@tanstack/react-query";

import type { QueryKeyMatcher } from "@/lib/query-keys";

import { bookKeys, matchesAnyBookChapters } from "@/features/books/api/book-keys";
import { relationshipKeys } from "@/features/character-relationships/api/relationship-keys";
import { matchesNotesKey } from "@/features/notes/api/notes-keys";
import { seriesKeys } from "@/features/series/api/series-keys";
import { matchesTagAggregateKey } from "@/features/tags/api/tags-keys";
import { classifyMutationError } from "@/lib/api-errors";
import { assertNever } from "@/lib/assert-never";
import { matchesAnyKeyPrefix, matchesApiRoot, retireQueries } from "@/lib/query-keys";

import { invalidateCharacterIdentityViews } from "./character-identity-sync";
import { characterKeys } from "./character-keys";

type CharacterKeyFamily = "bookChapters" | "notes" | "tagAggregates" | "trash";

const CHARACTER_CHANGE_EFFECTS = {
  createdInBook: ["notes", "tagAggregates"],
  renamed: ["notes"],
  renamedInBook: ["bookChapters", "notes", "tagAggregates"],
  restored: ["bookChapters", "notes", "tagAggregates", "trash"],
  softDeleted: ["bookChapters", "notes", "tagAggregates", "trash"],
  unlinkedFromBook: ["bookChapters", "notes"],
  updated: [],
  updatedInBook: ["bookChapters", "tagAggregates"],
} as const satisfies Record<string, readonly CharacterKeyFamily[]>;

type BookScopedCharacterChange = "renamedInBook" | "unlinkedFromBook" | "updatedInBook";

type CharacterChange = keyof typeof CHARACTER_CHANGE_EFFECTS;

const SOURCE_REVOKING_CHANGES: ReadonlySet<CharacterChange> = new Set<CharacterChange>([
  "softDeleted",
  "unlinkedFromBook",
]);

const matchesRevokedSourceView = matchesAnyKeyPrefix(
  relationshipKeys.all,
  seriesKeys.allCharactersScope(),
);

type CharacterChangeInput =
  | { bookId: string; change: BookScopedCharacterChange }
  | { change: Exclude<CharacterChange, BookScopedCharacterChange> };

function characterKeyFamilies(input: CharacterChangeInput) {
  return {
    bookChapters: matchesChangedChapters(input),
    notes: matchesNotesKey,
    tagAggregates: matchesTagAggregateKey,
    trash: matchesApiRoot("/api/trash"),
  } as const satisfies Record<CharacterKeyFamily, QueryKeyMatcher>;
}

function characterRemoved(queryClient: QueryClient, characterId: string): Promise<void> {
  const removedCharacterViews = matchesAnyKeyPrefix(
    characterKeys.detailsScope(characterId),
    characterKeys.books(characterId),
    characterKeys.exploreSummary(characterId),
    characterKeys.factsCharacterScope(characterId),
    characterKeys.factsTotalCharacterScope(characterId),
    characterKeys.ownerEdit(characterId),
  );
  retireQueries(queryClient, removedCharacterViews);

  return charactersChanged(queryClient, {
    change: "softDeleted",
    keep: [removedCharacterViews, matchesAnyKeyPrefix(characterKeys.deletionPreview(characterId))],
  });
}

function charactersChanged(
  queryClient: QueryClient,
  { keep = [], ...input }: CharacterChangeInput & { keep?: readonly QueryKeyMatcher[] },
): Promise<void> {
  if (SOURCE_REVOKING_CHANGES.has(input.change)) {
    void queryClient.resetQueries({ predicate: matchesRevokedSourceView });
    invalidateCharacterIdentityViews(queryClient, { keep: [...keep, matchesRevokedSourceView] });
  } else {
    invalidateCharacterIdentityViews(queryClient, { keep });
  }

  const families: readonly CharacterKeyFamily[] = CHARACTER_CHANGE_EFFECTS[input.change];
  const familyMatchers = characterKeyFamilies(input);
  const matchers: QueryKeyMatcher[] = families.map((family) => familyMatchers[family]);

  return queryClient.invalidateQueries({
    predicate: (query) => matchers.some((matches) => matches(query)),
  });
}

function charactersChangedWhenOutcomeUnknown(
  queryClient: QueryClient,
  { error, input }: { error: unknown; input: CharacterChangeInput },
): Promise<void> {
  if (classifyMutationError(error).kind !== "unknown") return Promise.resolve();
  return charactersChanged(queryClient, input);
}

function matchesChangedChapters(input: CharacterChangeInput): QueryKeyMatcher {
  switch (input.change) {
    case "createdInBook":
    case "renamed":
    case "restored":
    case "softDeleted":
    case "updated":
      return matchesAnyBookChapters;
    case "renamedInBook":
    case "unlinkedFromBook":
    case "updatedInBook":
      return matchesAnyKeyPrefix(bookKeys.chapters(input.bookId));
    default:
      return assertNever(input);
  }
}

export const characterChangeEffects = {
  characterRemoved,
  charactersChanged,
  charactersChangedWhenOutcomeUnknown,
};
