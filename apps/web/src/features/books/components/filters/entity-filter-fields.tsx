"use client";

import { useTranslations } from "next-intl";

import type { FacetOption, FacetOptionsStatus } from "@/components/facet-multiselect";

import { FacetMultiselect } from "@/components/facet-multiselect";
import { FilterSection } from "@/components/filters/filter-section";
import { useGenres } from "@/features/genres";
import { withSelectedFacetOptions } from "@/lib/filters/facet-options";

import { usePublishersSearch } from "../../api/use-publishers-search";
import { useRecentPublishers } from "../../api/use-recent-publishers";
import { LibraryEntityMultiselect } from "../library-entity-multiselect";
import { LibraryTagFilter } from "../library-tag-filter";

type AuthorFilterFieldProps = FacetFilterFieldProps & {
  isSearching?: boolean;
  onRememberName?: RememberEntityName;
  onSearchChange?: (term: string) => void;
  resolveLabel?: (id: string) => string | undefined;
};

type EntityFilterFieldProps = {
  label: string;
  onChange: (next: string[]) => void;
  value: string[];
};

type FacetFilterFieldProps = EntityFilterFieldProps & {
  onRetry: () => void;
  options: FacetOption[];
  status: FacetOptionsStatus;
};

type PickerFilterFieldProps = EntityFilterFieldProps & {
  id: string;
  onRememberName?: RememberEntityName;
  resolveName: (id: string) => string | undefined;
};

type RememberEntityName = (id: string, name: string) => void;

export function AuthorFilterField({
  isSearching,
  label,
  onChange,
  onRememberName,
  onRetry,
  onSearchChange,
  options,
  resolveLabel,
  status,
  value,
}: AuthorFilterFieldProps) {
  const t = useTranslations("books.library.filters");
  const tUnavailable = useTranslations("common.filters.unavailable");

  return (
    <FilterSection title={label}>
      <FacetMultiselect
        emptyText={t("authorEmpty")}
        fallbackLabel={() => tUnavailable("author")}
        isSearching={isSearching}
        label={label}
        onRetry={onRetry}
        onSearchChange={onSearchChange}
        onValueChange={(next) => {
          rememberOptionNames({ ids: next, onRememberName, options });
          onChange(next);
        }}
        options={options}
        placeholder={t("authorPlaceholder")}
        resolveLabel={resolveLabel}
        searchingText={t("authorSearching")}
        searchPlaceholder={t("authorPlaceholder")}
        selectedText={(count) => t("authorSelected", { count })}
        status={status}
        value={value}
      />
    </FilterSection>
  );
}

export function GenreFilterField({
  label,
  onChange,
  onRetry,
  options,
  status,
  value,
}: FacetFilterFieldProps) {
  const t = useTranslations("books.library.filters");
  const tCommon = useTranslations("common");
  const tUnavailable = useTranslations("common.filters.unavailable");
  const genres = useGenres({ refetchOnMount: false });
  const genreNameByKey = new Map((genres.data ?? []).map((genre) => [genre.key, genre.name]));
  const resolveLabel = (key: string) => genreNameByKey.get(key);

  function fallbackLabel(): string {
    if (genres.isPending) return tCommon("loading");
    return tUnavailable("genre");
  }

  return (
    <FilterSection title={label}>
      <FacetMultiselect
        emptyText={t("genreEmpty")}
        fallbackLabel={fallbackLabel}
        label={label}
        onRetry={onRetry}
        onValueChange={onChange}
        options={withSelectedFacetOptions({
          countsKnown: status === "success",
          fallbackLabel,
          options,
          optionsComplete: false,
          resolveLabel,
          selected: value,
        })}
        placeholder={t("genrePlaceholder")}
        resolveLabel={resolveLabel}
        searchPlaceholder={t("genreSearch")}
        selectedText={(count) => t("genreSelected", { count })}
        status={status}
        value={value}
      />
    </FilterSection>
  );
}

export function PublisherFilterField({
  id,
  label,
  onChange,
  onRememberName,
  resolveName,
  value,
}: PickerFilterFieldProps) {
  const t = useTranslations("books.library.filters");
  const tPublisher = useTranslations("books.publisher");
  const tUnavailable = useTranslations("common.filters.unavailable");

  return (
    <FilterSection title={label}>
      <LibraryEntityMultiselect
        allHeading={tPublisher("allHeading")}
        empty={t("publisherEmpty")}
        icon="building"
        id={id}
        label={label}
        onAdd={(item) => {
          onRememberName?.(item.id, item.name);
          onChange([...value, item.id]);
        }}
        onRemove={(removedId) => onChange(value.filter((selected) => selected !== removedId))}
        placeholder={t("publisherPlaceholder")}
        recentHeading={tPublisher("recentHeading")}
        removeLabel={(name) => t("removePublisher", { name })}
        resolveName={(publisherId) => resolveName(publisherId) ?? tUnavailable("publisher")}
        searching={t("publisherSearching")}
        useRecent={useRecentPublishers}
        useSearch={usePublishersSearch}
        value={value}
      />
    </FilterSection>
  );
}

export function TagFilterField({
  id,
  label,
  onChange,
  onRememberName,
  resolveName,
  value,
}: PickerFilterFieldProps) {
  const t = useTranslations("books.library.filters");
  const tClassification = useTranslations("books.classification");

  return (
    <FilterSection title={label}>
      <LibraryTagFilter
        emptyLabel={t("tagEmpty")}
        id={id}
        label={label}
        onAdd={(tag) => {
          onRememberName?.(tag.id, tag.name);
          onChange([...value, tag.id]);
        }}
        onRemove={(removedId) => onChange(value.filter((selected) => selected !== removedId))}
        placeholder={t("tagPlaceholder")}
        removeLabel={(name) => t("removeTag", { name })}
        resolveName={resolveName}
        searchingLabel={t("tagSearching")}
        suggestionsHeading={tClassification("tagsSuggestions")}
        value={value}
      />
    </FilterSection>
  );
}

function rememberOptionNames({
  ids,
  onRememberName,
  options,
}: {
  ids: readonly string[];
  onRememberName: RememberEntityName | undefined;
  options: readonly FacetOption[];
}): void {
  if (onRememberName === undefined) return;
  for (const id of ids) {
    const option = options.find((entry) => entry.value === id);
    if (option !== undefined) onRememberName(id, option.label);
  }
}
