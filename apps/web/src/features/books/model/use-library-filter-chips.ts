"use client";

import { TAG_COLOR_DEFAULT, type TagView } from "@app/shared";
import { useTranslations } from "next-intl";

import type { ActiveFilterChip } from "@/components/catalog/active-filters";

import { rangeLabel } from "@/lib/filter-chips";

import type { LibraryQueryState, LibraryScope } from "./library-query";
import type { UseLibraryQueryResult } from "./use-library-query";

import { LIBRARY_PUBLISHER_PRESENCE_DEFAULT } from "./library-query";
import { scopedQuickFilter } from "./library-quick-filters";

export type LibraryChipLabelSources = {
  authorName: (id: string) => string | undefined;
  genreName: (key: string) => string | undefined;
  pending: { authors: boolean; genres: boolean; tags: boolean };
  resolveEntityName: (id: string) => string | undefined;
  resolveTag: (id: string) => TagView | undefined;
};

type UseLibraryFilterChipsOptions = {
  labelSources: LibraryChipLabelSources;
  scope: LibraryScope;
  setState: UseLibraryQueryResult["setState"];
  state: LibraryQueryState;
};

export function useLibraryFilterChips({
  labelSources,
  scope,
  setState,
  state,
}: UseLibraryFilterChipsOptions): ActiveFilterChip[] {
  const { authorName, genreName, pending, resolveEntityName, resolveTag } = labelSources;
  const t = useTranslations("books.library.activeFilters");
  const tCommon = useTranslations("common");
  const tUnavailable = useTranslations("common.filters.unavailable");
  const tStatus = useTranslations("books.readingStatus.options");
  const tOwner = useTranslations("books.ownershipStatus.options");
  const tFormat = useTranslations("books.format.options");
  const tAge = useTranslations("books.classification.ageCategoryLabels");
  const tLanguage = useTranslations("books.classification.languageLabels");
  const tBookType = useTranslations("books.library.filters.bookType");
  const tSections = useTranslations("books.library.filters.sections");

  function unresolvedLabel({
    entity,
    isPending,
  }: {
    entity: "author" | "genre" | "tag";
    isPending: boolean;
  }): string {
    return isPending ? tCommon("loading") : tUnavailable(entity);
  }

  const chips: ActiveFilterChip[] = [];
  const unrepresented =
    scopedQuickFilter(state, scope) === null ? state : withoutQuickPresetFields(state);

  for (const value of unrepresented.status) {
    chips.push({
      key: `status:${value}`,
      label: tStatus(value),
      onRemove: () => void setState({ status: state.status.filter((item) => item !== value) }),
    });
  }

  for (const value of unrepresented.owner) {
    chips.push({
      key: `owner:${value}`,
      label: tOwner(value),
      onRemove: () => void setState({ owner: state.owner.filter((item) => item !== value) }),
    });
  }

  for (const value of state.format) {
    chips.push({
      key: `format:${value}`,
      label: tFormat(value),
      onRemove: () => void setState({ format: state.format.filter((item) => item !== value) }),
    });
  }

  for (const value of state.genre) {
    chips.push({
      key: `genre:${value}`,
      label: genreName(value) ?? unresolvedLabel({ entity: "genre", isPending: pending.genres }),
      onRemove: () => void setState({ genre: state.genre.filter((item) => item !== value) }),
    });
  }

  for (const value of state.tag) {
    chips.push({
      key: `tag:${value}`,
      label:
        resolveTag(value)?.name ??
        resolveEntityName(value) ??
        unresolvedLabel({ entity: "tag", isPending: pending.tags }),
      onRemove: () => void setState({ tag: state.tag.filter((item) => item !== value) }),
      tagColor: resolveTag(value)?.color ?? TAG_COLOR_DEFAULT,
    });
  }

  for (const value of state.ageCategory) {
    chips.push({
      accessibleLabel: t("groupValue", { group: tSections("ageCategory"), value: tAge(value) }),
      key: `age:${value}`,
      label: tAge(value),
      onRemove: () =>
        void setState({ ageCategory: state.ageCategory.filter((item) => item !== value) }),
    });
  }

  for (const value of state.language) {
    chips.push({
      key: `language:${value}`,
      label: tLanguage(value),
      onRemove: () => void setState({ language: state.language.filter((item) => item !== value) }),
    });
  }

  for (const value of state.author) {
    chips.push({
      key: `author:${value}`,
      label: t("author", {
        name:
          authorName(value) ??
          resolveEntityName(value) ??
          unresolvedLabel({ entity: "author", isPending: pending.authors }),
      }),
      onRemove: () => void setState({ author: state.author.filter((item) => item !== value) }),
    });
  }

  for (const value of state.publisher) {
    chips.push({
      key: `publisher:${value}`,
      label: t("publisher", { name: resolveEntityName(value) ?? tUnavailable("publisher") }),
      onRemove: () =>
        void setState({ publisher: state.publisher.filter((item) => item !== value) }),
    });
  }

  if (state.publisherPresence !== LIBRARY_PUBLISHER_PRESENCE_DEFAULT) {
    chips.push({
      key: "publisherPresence",
      label: t(`publisherPresence.${state.publisherPresence}`),
      onRemove: () => void setState({ publisherPresence: null }),
    });
  }

  if (unrepresented.bookType !== null) {
    chips.push({
      key: "bookType",
      label: tBookType(unrepresented.bookType),
      onRemove: () => void setState({ bookType: null }),
    });
  }

  if (unrepresented.isFavorite === true) {
    chips.push({
      key: "isFavorite",
      label: t("favorite"),
      onRemove: () => void setState({ isFavorite: null }),
    });
  }

  if (state.hasCover !== null) {
    chips.push({
      key: "hasCover",
      label: state.hasCover ? t("coverWith") : t("coverWithout"),
      onRemove: () => void setState({ hasCover: null }),
    });
  }

  if (state.hasRating !== null) {
    chips.push({
      key: "hasRating",
      label: state.hasRating ? t("ratedWith") : t("ratedWithout"),
      onRemove: () => void setState({ hasRating: null }),
    });
  }

  const ratingChip = rangeLabel({
    from: (value) => t("ratingFrom", { value }),
    max: state.ratingMax,
    min: state.ratingMin,
    range: (min, max) => t("ratingRange", { max, min }),
    to: (value) => t("ratingTo", { value }),
  });
  if (ratingChip !== null) {
    chips.push({
      key: "rating",
      label: ratingChip,
      onRemove: () => void setState({ ratingMax: null, ratingMin: null }),
    });
  }

  const yearChip = rangeLabel({
    from: (value) => t("yearFrom", { value }),
    max: state.yearMax,
    min: state.yearMin,
    range: (min, max) => t("yearRange", { max, min }),
    to: (value) => t("yearTo", { value }),
  });
  if (yearChip !== null) {
    chips.push({
      accessibleLabel: t("groupValue", { group: tSections("year"), value: yearChip }),
      key: "year",
      label: yearChip,
      onRemove: () => void setState({ yearMax: null, yearMin: null }),
    });
  }

  const pagesChip = rangeLabel({
    from: (value) => t("pagesFrom", { value }),
    max: state.pagesMax,
    min: state.pagesMin,
    range: (min, max) => t("pagesRange", { max, min }),
    to: (value) => t("pagesTo", { value }),
  });
  if (pagesChip !== null) {
    chips.push({
      key: "pages",
      label: pagesChip,
      onRemove: () => void setState({ pagesMax: null, pagesMin: null }),
    });
  }

  return chips;
}

function withoutQuickPresetFields(state: LibraryQueryState): LibraryQueryState {
  return { ...state, bookType: null, isFavorite: null, owner: [], status: [] };
}
