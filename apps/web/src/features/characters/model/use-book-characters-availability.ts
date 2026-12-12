"use client";

import type { BookView } from "@app/shared";

import { useBookHasRelationships } from "@/features/character-relationships";

import type { BookCharactersAvailability, Loadable } from "./book-characters-availability";
import type { CharactersViewMode } from "./characters-view-mode";

import { useBookCharacterSummary } from "../api/use-book-character-summary";
import {
  RELATIONSHIP_PARTICIPANTS_MIN,
  resolveBookCharactersAvailability,
} from "./book-characters-availability";
import { toCharacterBookContext } from "./characters-roster-query";

type UseBookCharactersAvailabilityResult = BookCharactersAvailability & {
  retry: () => void;
  shouldResetMode: boolean;
};

export function useBookCharactersAvailability({
  book,
  mode,
}: {
  book: BookView;
  mode: CharactersViewMode;
}): UseBookCharactersAvailabilityResult {
  const bookContext = toCharacterBookContext(book);
  const visible = useBookCharacterSummary(book.id, bookContext);
  const visibleCount = toLoadable({
    isLoadingError: visible.isLoadingError,
    value: visible.data?.totalVisibleCharacters,
  });

  const needsUngatedCount =
    mode === "relationships" &&
    bookContext.contextBookId !== undefined &&
    visibleCount.kind === "ready" &&
    visibleCount.value < RELATIONSHIP_PARTICIPANTS_MIN;
  const ungated = useBookCharacterSummary(book.id, {}, { enabled: needsUngatedCount });
  const ungatedCount = toLoadable({
    isLoadingError: ungated.isLoadingError,
    value: ungated.data?.totalVisibleCharacters,
  });

  const needsRelationshipCheck = visibleCount.kind === "ready" && visibleCount.value === 0;
  const relationships = useBookHasRelationships({
    bookId: book.id,
    enabled: needsRelationshipCheck,
  });
  const hasRelationships: Loadable<boolean> = needsRelationshipCheck
    ? toLoadable({
        isLoadingError: relationships.isLoadingError,
        value: relationships.hasRelationships,
      })
    : { kind: "pending" };

  const availability = resolveBookCharactersAvailability({
    authoringCount: needsUngatedCount ? ungatedCount : visibleCount,
    hasRelationships,
    mode,
    visibleCount,
  });
  const isDeciding = visible.isFetching || relationships.isFetching;

  function retry() {
    if (visible.isLoadingError) void visible.refetch();
    if (ungated.isLoadingError) void ungated.refetch();
    if (relationships.isLoadingError) void relationships.refetch();
  }

  return {
    ...availability,
    retry,
    shouldResetMode: availability.content === "list" && mode !== "list" && !isDeciding,
  };
}

function toLoadable<T>({
  isLoadingError,
  value,
}: {
  isLoadingError: boolean;
  value: T | undefined;
}): Loadable<T> {
  if (value !== undefined) return { kind: "ready", value };
  return isLoadingError ? { kind: "error" } : { kind: "pending" };
}
