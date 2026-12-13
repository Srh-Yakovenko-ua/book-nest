"use client";

import type { BookView, Nullable } from "@app/shared";

import type { RefetchErrorState } from "@/components/refetch-error-banner";

import { useBookHasRelationships } from "@/features/character-relationships";
import { assertNever } from "@/lib/assert-never";

import type { BookCharactersAvailability, Loadable } from "./book-characters-availability";
import type { CharactersViewMode } from "./characters-view-mode";

import { useBookCharacterSummary } from "../api/use-book-character-summary";
import {
  RELATIONSHIP_PARTICIPANTS_MIN,
  resolveBookCharactersAvailability,
  toConfirmedCount,
} from "./book-characters-availability";
import { toCharacterBookContext } from "./characters-roster-query";

type UseBookCharactersAvailabilityResult = BookCharactersAvailability & {
  countError: Nullable<RefetchErrorState>;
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
    errorUpdateCount: visible.errorUpdateCount,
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
    errorUpdateCount: ungated.errorUpdateCount,
    isLoadingError: ungated.isLoadingError,
    value: ungated.data?.totalVisibleCharacters,
  });
  const authoringCount = needsUngatedCount ? ungatedCount : visibleCount;

  const needsRelationshipCheck = visibleCount.kind === "ready" && visibleCount.value === 0;
  const relationships = useBookHasRelationships({
    bookId: book.id,
    enabled: needsRelationshipCheck,
  });
  const hasRelationships: Loadable<boolean> = needsRelationshipCheck
    ? toLoadable({
        errorUpdateCount: relationships.errorUpdateCount,
        isLoadingError: relationships.isLoadingError,
        value: relationships.hasRelationships,
      })
    : { kind: "pending" };

  const availability = resolveBookCharactersAvailability({
    authoringCount,
    confirmedCount: toConfirmedCount({
      count: visibleCount,
      isPlaceholderData: visible.isPlaceholderData,
      isRefetchError: visible.isRefetchError,
    }),
    hasRelationships,
    mode,
    visibleCount,
  });
  const isDeciding = visible.isFetching || relationships.isFetching;

  function retry() {
    if (visible.isError) void visible.refetch();
    if (ungated.isLoadingError) void ungated.refetch();
    if (relationships.isLoadingError) void relationships.refetch();
  }

  return {
    ...availability,
    countError: toCountError({ authoringCount, onRetry: retry }),
    retry,
    shouldResetMode: availability.content === "list" && mode !== "list" && !isDeciding,
  };
}

function toCountError({
  authoringCount,
  onRetry,
}: {
  authoringCount: Loadable<number>;
  onRetry: () => void;
}): Nullable<RefetchErrorState> {
  switch (authoringCount.kind) {
    case "error":
      return { isRetrying: false, onRetry };
    case "pending":
    case "ready":
      return null;
    case "retrying":
      return { isRetrying: true, onRetry };
    default:
      return assertNever(authoringCount);
  }
}

function toLoadable<T>({
  errorUpdateCount,
  isLoadingError,
  value,
}: {
  errorUpdateCount: number;
  isLoadingError: boolean;
  value: T | undefined;
}): Loadable<T> {
  if (value !== undefined) return { kind: "ready", value };
  if (isLoadingError) return { kind: "error" };
  return errorUpdateCount > 0 ? { kind: "retrying" } : { kind: "pending" };
}
