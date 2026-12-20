import type { QueryClient } from "@tanstack/react-query";

import type { QueryKeyMatcher } from "@/lib/query-keys";

import { bookKeys, matchesAnyBookChapters } from "@/features/books/api/book-keys";
import { matchesNotesKey } from "@/features/notes/api/notes-keys";
import { matchesTagAggregateKey } from "@/features/tags/api/tags-keys";
import { classifyMutationError } from "@/lib/api-errors";
import { assertNever } from "@/lib/assert-never";
import { matchesAnyKeyPrefix, matchesApiRoot } from "@/lib/query-keys";

import { invalidateCharacterIdentityViews } from "./character-identity-sync";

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

function charactersChanged(queryClient: QueryClient, input: CharacterChangeInput): Promise<void> {
  invalidateCharacterIdentityViews(queryClient);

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

export const characterChangeEffects = { charactersChanged, charactersChangedWhenOutcomeUnknown };
