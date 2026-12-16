"use client";

import { TAG_COLOR_DEFAULT } from "@app/shared";
import { useTranslations } from "next-intl";

import type { ActiveFilterChip } from "@/components/catalog/active-filters";

import { rangeLabel } from "@/lib/filter-chips";

import type { QueueFilterState } from "./reading-queue-filters";
import type { LibraryChipLabelSources } from "./use-library-filter-chips";
import type { UseReadingQueueQueryResult } from "./use-reading-queue-query";

type UseReadingQueueFilterChipsOptions = {
  filters: QueueFilterState;
  labelSources: LibraryChipLabelSources;
  setState: UseReadingQueueQueryResult["setState"];
};

export function useReadingQueueFilterChips({
  filters,
  labelSources,
  setState,
}: UseReadingQueueFilterChipsOptions): ActiveFilterChip[] {
  const { authorName, genreName, pending, resolveEntityName, resolveTag } = labelSources;
  const t = useTranslations("books.library.activeFilters");
  const tCommon = useTranslations("common");
  const tUnavailable = useTranslations("common.filters.unavailable");
  const tQueue = useTranslations("readingQueue.filters");
  const tPriority = useTranslations("books.organization.priority");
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

  for (const value of filters.priority) {
    chips.push({
      key: `priority:${value}`,
      label: t("groupValue", { group: tQueue("priority"), value: tPriority(`${value}.label`) }),
      onRemove: () =>
        void setState({ priority: filters.priority.filter((item) => item !== value) }),
    });
  }

  for (const value of filters.status) {
    chips.push({
      key: `status:${value}`,
      label: tStatus(value),
      onRemove: () => void setState({ status: filters.status.filter((item) => item !== value) }),
    });
  }

  for (const value of filters.owner) {
    chips.push({
      key: `owner:${value}`,
      label: tOwner(value),
      onRemove: () => void setState({ owner: filters.owner.filter((item) => item !== value) }),
    });
  }

  for (const value of filters.format) {
    chips.push({
      key: `format:${value}`,
      label: tFormat(value),
      onRemove: () => void setState({ format: filters.format.filter((item) => item !== value) }),
    });
  }

  for (const value of filters.genre) {
    chips.push({
      key: `genre:${value}`,
      label: genreName(value) ?? unresolvedLabel({ entity: "genre", isPending: pending.genres }),
      onRemove: () => void setState({ genre: filters.genre.filter((item) => item !== value) }),
    });
  }

  for (const value of filters.tag) {
    chips.push({
      key: `tag:${value}`,
      label:
        resolveTag(value)?.name ??
        resolveEntityName(value) ??
        unresolvedLabel({ entity: "tag", isPending: pending.tags }),
      onRemove: () => void setState({ tag: filters.tag.filter((item) => item !== value) }),
      tagColor: resolveTag(value)?.color ?? TAG_COLOR_DEFAULT,
    });
  }

  for (const value of filters.ageCategory) {
    chips.push({
      accessibleLabel: t("groupValue", { group: tSections("ageCategory"), value: tAge(value) }),
      key: `age:${value}`,
      label: tAge(value),
      onRemove: () =>
        void setState({ ageCategory: filters.ageCategory.filter((item) => item !== value) }),
    });
  }

  for (const value of filters.language) {
    chips.push({
      key: `language:${value}`,
      label: tLanguage(value),
      onRemove: () =>
        void setState({ language: filters.language.filter((item) => item !== value) }),
    });
  }

  for (const value of filters.author) {
    chips.push({
      key: `author:${value}`,
      label: t("author", {
        name:
          authorName(value) ??
          resolveEntityName(value) ??
          unresolvedLabel({ entity: "author", isPending: pending.authors }),
      }),
      onRemove: () => void setState({ author: filters.author.filter((item) => item !== value) }),
    });
  }

  for (const value of filters.publisher) {
    chips.push({
      key: `publisher:${value}`,
      label: t("publisher", { name: resolveEntityName(value) ?? tUnavailable("publisher") }),
      onRemove: () =>
        void setState({ publisher: filters.publisher.filter((item) => item !== value) }),
    });
  }

  if (filters.bookType !== null) {
    chips.push({
      key: "bookType",
      label: tBookType(filters.bookType),
      onRemove: () => void setState({ bookType: null }),
    });
  }

  if (filters.hasCover !== null) {
    chips.push({
      key: "hasCover",
      label: filters.hasCover ? t("coverWith") : t("coverWithout"),
      onRemove: () => void setState({ hasCover: null }),
    });
  }

  const ratingChip = rangeLabel({
    from: (value) => t("ratingFrom", { value }),
    max: filters.ratingMax,
    min: filters.ratingMin,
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
    max: filters.yearMax,
    min: filters.yearMin,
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
    max: filters.pagesMax,
    min: filters.pagesMin,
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
