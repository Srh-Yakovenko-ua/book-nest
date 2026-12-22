"use client";

import {
  BOOK_TAGS_MAX,
  normalizeName,
  TAG_NAME_ALLOWED_CHARS,
  TAG_NAME_MAX,
  TAG_NAME_MIN,
} from "@app/shared";
import { useTranslations } from "next-intl";

import { useDebouncedValue } from "@/hooks/use-debounced-value";

import { useTagsSearch } from "../api/use-tags-search";
import { resolveLookup } from "./resolve-lookup";

const SEARCH_DEBOUNCE_MS = 250;

export function useBookTagOptions({
  draft,
  selected,
}: {
  draft: string;
  selected: readonly string[];
}) {
  const t = useTranslations("books.classification");
  const debouncedDraft = useDebouncedValue(draft, SEARCH_DEBOUNCE_MS);
  const query = useTagsSearch(debouncedDraft);
  const loaded = query.data ?? [];
  const lookup = resolveLookup({
    debouncedTerm: debouncedDraft,
    itemCount: loaded.length,
    query,
    term: draft,
  });

  const term = draft.trim();
  const selectedNames = new Set(selected.map(normalizeName));
  const isAtMax = selected.length >= BOOK_TAGS_MAX;
  const isSelected = selectedNames.has(normalizeName(term));
  const invalidReason = term === "" ? undefined : reasonOf(term);
  const exactMatch = lookup.isStale
    ? undefined
    : loaded.find((tag) => normalizeName(tag.name) === normalizeName(term));
  const canCreate =
    term !== "" &&
    invalidReason === undefined &&
    !isAtMax &&
    !isSelected &&
    exactMatch === undefined &&
    lookup.isEveryMatchLoaded;

  function reasonOf(name: string): string | undefined {
    if (name.length < TAG_NAME_MIN) return t("tagsTooShort");
    if (name.length > TAG_NAME_MAX) return t("tagsTooLong", { max: TAG_NAME_MAX });
    if (!TAG_NAME_ALLOWED_CHARS.test(name)) return t("tagsInvalidChars");
    return undefined;
  }

  return {
    canCreate,
    committableName: exactMatch?.name ?? (canCreate ? term : undefined),
    invalidReason,
    isAtMax,
    isSelected,
    lookup,
    suggestions: loaded.filter((tag) => !selectedNames.has(normalizeName(tag.name))),
    term,
  };
}
