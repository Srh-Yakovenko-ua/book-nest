"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useId } from "react";

import type { FacetOption } from "@/components/facet-multiselect";

import { FilterSection } from "@/components/filters/filter-section";
import { FilterSheet } from "@/components/filters/filter-sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AuthorFilterField,
  BookFormatFilter,
  BookTypeFilterField,
  GenreFilterField,
  OwnershipStatusFilterField,
  ReadingStatusFilterField,
} from "@/features/books";
import { useFilterDraft } from "@/hooks/use-filter-draft";
import { facetOptionsStatus } from "@/lib/filters/facet-options";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";

import type { ListDetailQueryState } from "../model/list-detail-query";
import type { UseListDetailQueryResult } from "../model/use-list-detail-query";

import { useListFacets } from "../api/use-list-facets";
import {
  countListDetailAdvancedFilters,
  LIST_DETAIL_ADVANCED_FILTER_DEFAULTS,
  listDetailAdvancedFilterValuesOf,
  toListDetailAdvancedFilterPatch,
} from "../model/list-detail-advanced-filter-values";
import { LIST_DETAIL_VALUES } from "../model/list-detail-query";

const TRI_STATE_CHOICES = {
  favorite: ["all", "only", "without"],
  queue: ["all", "in", "notIn"],
} as const;

type FavoriteChoice = (typeof TRI_STATE_CHOICES.favorite)[number];

type ListAdvancedFiltersProps = {
  id: string;
  setState: UseListDetailQueryResult["setState"];
  state: ListDetailQueryState;
};

type QueueChoice = (typeof TRI_STATE_CHOICES.queue)[number];

export function ListAdvancedFilters({ id, setState, state }: ListAdvancedFiltersProps) {
  const t = useTranslations("lists.details.filters");
  const tCommon = useTranslations("common");
  const fieldId = useId();
  const queueIds = { title: `${fieldId}-queue-title`, trigger: `${fieldId}-queue-trigger` };
  const favoriteIds = {
    title: `${fieldId}-favorite-title`,
    trigger: `${fieldId}-favorite-trigger`,
  };
  const filterDraft = useFilterDraft({
    committed: listDetailAdvancedFilterValuesOf(state),
    defaults: LIST_DETAIL_ADVANCED_FILTER_DEFAULTS,
    isEqual: areFilterValuesEqual,
    onApply: (values) => void setState(toListDetailAdvancedFilterPatch(values)),
    scopeKey: id,
  });
  const { draft, patchDraft } = filterDraft;
  const facets = useListFacets(id);
  const facetsStatus = facetOptionsStatus(facets);
  const retryFacets = () => void facets.refetch();

  const authorOptions: FacetOption[] = (facets.data?.authors ?? []).map((author) => ({
    count: author.count,
    label: author.name,
    value: author.id,
  }));
  const genreOptions: FacetOption[] = (facets.data?.genres ?? []).map((genre) => ({
    count: genre.count,
    label: genre.name,
    value: genre.key,
  }));

  return (
    <FilterSheet
      activeCount={countListDetailAdvancedFilters(state)}
      canApply={filterDraft.canApply}
      canReset={filterDraft.canReset}
      description={t("description")}
      onApply={filterDraft.applyDraft}
      onOpenChange={filterDraft.changeOpen}
      onReset={filterDraft.resetDraft}
      open={filterDraft.open}
    >
      <ReadingStatusFilterField
        label={t("groups.status")}
        onChange={(status) => patchDraft({ status })}
        options={LIST_DETAIL_VALUES.status}
        value={draft.status}
      />
      <OwnershipStatusFilterField
        label={t("groups.ownership")}
        onChange={(owner) => patchDraft({ owner })}
        optionLabels={{ none: t("ownership.none") }}
        options={LIST_DETAIL_VALUES.owner}
        value={draft.owner}
      />
      <BookFormatFilter
        onValueChange={(format) => patchDraft({ format })}
        options={LIST_DETAIL_VALUES.format}
        value={draft.format}
      />
      <GenreFilterField
        label={t("groups.genre")}
        onChange={(genre) => patchDraft({ genre })}
        onRetry={retryFacets}
        options={genreOptions}
        status={facetsStatus}
        value={draft.genre}
      />
      <AuthorFilterField
        label={t("groups.author")}
        onChange={(author) => patchDraft({ author })}
        onRetry={retryFacets}
        options={authorOptions}
        status={facetsStatus}
        value={draft.author}
      />
      <BookTypeFilterField
        label={t("groups.bookType")}
        onChange={(bookType) => patchDraft({ bookType })}
        options={LIST_DETAIL_VALUES.bookType}
        value={draft.bookType}
      />

      <FilterSection title={t("groups.queue")} titleId={queueIds.title}>
        <Select
          onValueChange={(next) => patchDraft({ inQueue: queueChoiceToValue(next) })}
          value={queueChoiceOf(draft.inQueue)}
        >
          <SelectTrigger
            aria-labelledby={`${queueIds.title} ${queueIds.trigger}`}
            className="h-10 w-full data-[size=default]:h-10 max-sm:h-11 max-sm:data-[size=default]:h-11"
            clearLabel={tCommon("clear")}
            id={queueIds.trigger}
            isClearable={draft.inQueue !== null}
            onClear={() => patchDraft({ inQueue: null })}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TRI_STATE_CHOICES.queue.map((choice) => (
              <SelectItem key={choice} value={choice}>
                {t(`queue.${choice}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterSection>

      <FilterSection title={t("groups.favorite")} titleId={favoriteIds.title}>
        <Select
          onValueChange={(next) => patchDraft({ isFavorite: favoriteChoiceToValue(next) })}
          value={favoriteChoiceOf(draft.isFavorite)}
        >
          <SelectTrigger
            aria-labelledby={`${favoriteIds.title} ${favoriteIds.trigger}`}
            className="h-10 w-full data-[size=default]:h-10 max-sm:h-11 max-sm:data-[size=default]:h-11"
            clearLabel={tCommon("clear")}
            id={favoriteIds.trigger}
            isClearable={draft.isFavorite !== null}
            onClear={() => patchDraft({ isFavorite: null })}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TRI_STATE_CHOICES.favorite.map((choice) => (
              <SelectItem key={choice} value={choice}>
                {t(`favorite.${choice}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterSection>
    </FilterSheet>
  );
}

function favoriteChoiceOf(isFavorite: Nullable<boolean>): FavoriteChoice {
  if (isFavorite === null) return "all";
  return isFavorite ? "only" : "without";
}

function favoriteChoiceToValue(choice: string): Nullable<boolean> {
  if (choice === "only") return true;
  if (choice === "without") return false;
  return null;
}

function queueChoiceOf(inQueue: Nullable<boolean>): QueueChoice {
  if (inQueue === null) return "all";
  return inQueue ? "in" : "notIn";
}

function queueChoiceToValue(choice: string): Nullable<boolean> {
  if (choice === "in") return true;
  if (choice === "notIn") return false;
  return null;
}
