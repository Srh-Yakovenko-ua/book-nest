"use client";

import type { ReactNode } from "react";

import { SeriesReadingStateSchema, SeriesStatusSchema } from "@app/shared";
import { useTranslations } from "next-intl";

import type { FacetOption, FacetOptionsStatus } from "@/components/facet-multiselect";
import type { FilterDraftController } from "@/hooks/use-filter-draft";

import { FacetMultiselect } from "@/components/facet-multiselect";
import { PresenceFilterField } from "@/components/filters/fields/presence-filter-field";
import { FilterSection } from "@/components/filters/filter-section";
import { FilterSheet } from "@/components/filters/filter-sheet";
import { UiIcon } from "@/components/icons";
import { ChipGroup } from "@/components/ui/chip-group";
import { useGenres } from "@/features/genres";
import { assertNever } from "@/lib/assert-never";
import { withSelectedFacetOptions } from "@/lib/filters/facet-options";

import type { NotesArchiveFacets } from "../api/use-notes-facets";
import type {
  NotesArchiveConfig,
  NotesArchiveDimension,
  NotesFacetDimension,
} from "../model/notes-archive-config";
import type { NotesAdvancedValues } from "../model/notes-archive-query";

import { notesSectionKey } from "../model/notes-archive-config";
import {
  categorySelectionLabel,
  customCategorySelectionValue,
  fromCategorySelectionValues,
  standardCategorySelectionValue,
  toCategorySelectionValues,
} from "../model/notes-category-selection";

type DimensionFieldProps = {
  config: NotesArchiveConfig;
  draft: NotesAdvancedValues;
  facets: NotesFilterFacets;
  onChange: (patch: Partial<NotesAdvancedValues>) => void;
};

type FacetFieldProps = {
  dimension: NotesFacetFieldDimension;
  facets: NotesFilterFacets;
  label?: string;
  onValueChange: (next: string[]) => void;
  options: readonly FacetOption[];
  resolveLabel?: (value: string) => string | undefined;
  stableOptions?: readonly FacetOption[];
  value: string[];
};

type NotesAdvancedFiltersProps = {
  activeCount: number;
  children?: ReactNode;
  config: NotesArchiveConfig;
  description?: string;
  facets: NotesFilterFacets;
  filterDraft: FilterDraftController<NotesAdvancedValues>;
};

type NotesFacetFieldDimension = "category" | NotesFacetDimension;

type NotesFilterFacets = {
  characterLabel: (characterId: string) => string | undefined;
  countsKnown: boolean;
  data: NotesArchiveFacets | undefined;
  onRetry: () => void;
  stableOptions?: Readonly<Record<NotesFacetDimension, readonly FacetOption[]>>;
  status: FacetOptionsStatus;
};

const NOTES_FILTER_SECTION_RANK = {
  author: 6,
  book: 5,
  category: 2,
  character: 7,
  genre: 3,
  hasChapter: 9,
  hasPage: 8,
  reading: 1,
  series: 4,
  status: 0,
} as const satisfies Record<NotesArchiveDimension, number>;

const UNAVAILABLE_LABEL_KEY = {
  author: "author",
  book: "book",
  category: "value",
  character: "character",
  genre: "genre",
  series: "series",
} as const satisfies Record<NotesFacetFieldDimension, string>;

export function NotesAdvancedFilters({
  activeCount,
  children,
  config,
  description,
  facets,
  filterDraft,
}: NotesAdvancedFiltersProps) {
  const t = useTranslations("notes.archive.advancedFilters");
  const sections = [...config.dimensions].sort(
    (left, right) => NOTES_FILTER_SECTION_RANK[left] - NOTES_FILTER_SECTION_RANK[right],
  );

  return (
    <FilterSheet
      activeCount={activeCount}
      canApply={filterDraft.canApply}
      canReset={filterDraft.canReset}
      description={description ?? t("description")}
      onApply={filterDraft.applyDraft}
      onOpenChange={filterDraft.changeOpen}
      onReset={filterDraft.resetDraft}
      open={filterDraft.open}
    >
      {sections.map((dimension) => (
        <FilterSection key={dimension} title={t(`sections.${notesSectionKey(config, dimension)}`)}>
          <DimensionField
            config={config}
            dimension={dimension}
            draft={filterDraft.draft}
            facets={facets}
            onChange={filterDraft.patchDraft}
          />
        </FilterSection>
      ))}
      {children}
    </FilterSheet>
  );
}

function CategoryField({ draft, facets, onChange }: DimensionFieldProps) {
  const tCategories = useTranslations("notes.categories");

  const options: FacetOption[] = [
    ...(facets.data?.categories ?? []).map(({ category, count }) => ({
      count,
      label: tCategories(category),
      value: standardCategorySelectionValue(category),
    })),
    ...(facets.data?.customCategories ?? []).map(({ count, value }) => ({
      count,
      label: tCategories("custom", { value }),
      value: customCategorySelectionValue(value),
    })),
  ];

  return (
    <FacetField
      dimension="category"
      facets={facets}
      onValueChange={(next) => onChange(fromCategorySelectionValues(next))}
      options={options}
      resolveLabel={(value) =>
        categorySelectionLabel(value, {
          custom: (custom) => tCategories("custom", { value: custom }),
          standard: (category) => tCategories(category),
        })
      }
      value={toCategorySelectionValues(draft)}
    />
  );
}

function CharacterField({ config, draft, facets, onChange }: DimensionFieldProps) {
  const t = useTranslations("notes.archive.advancedFilters");
  const sectionKey = notesSectionKey(config, "character");

  return (
    <div className="flex flex-col gap-1.5">
      <FacetField
        dimension="character"
        facets={facets}
        label={t(`sections.${sectionKey}`)}
        onValueChange={(character) => onChange({ character })}
        options={facets.data?.options.character ?? []}
        resolveLabel={facets.characterLabel}
        stableOptions={facets.stableOptions?.character}
        value={draft.character}
      />
      <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
        <UiIcon className="mt-px shrink-0" name="eye-off" size={12} />
        {t(
          sectionKey === "otherCharacters" ? "fields.character.otherHint" : "fields.character.hint",
        )}
      </p>
    </div>
  );
}

function DimensionField({
  dimension,
  ...props
}: DimensionFieldProps & { dimension: NotesArchiveDimension }) {
  const t = useTranslations("notes.archive.advancedFilters");

  switch (dimension) {
    case "author":
      return (
        <FacetField
          dimension="author"
          facets={props.facets}
          onValueChange={(author) => props.onChange({ author })}
          options={props.facets.data?.options.author ?? []}
          stableOptions={props.facets.stableOptions?.author}
          value={props.draft.author}
        />
      );
    case "book":
      return (
        <FacetField
          dimension="book"
          facets={props.facets}
          onValueChange={(book) => props.onChange({ book })}
          options={props.facets.data?.options.book ?? []}
          stableOptions={props.facets.stableOptions?.book}
          value={props.draft.book}
        />
      );
    case "category":
      return <CategoryField {...props} />;
    case "character":
      return <CharacterField {...props} />;
    case "genre":
      return <GenreField {...props} />;
    case "hasChapter":
    case "hasPage":
      return (
        <PresenceFilterField
          labels={{
            any: t("presence.any"),
            no: t("presence.no"),
            yes: t("presence.yes"),
          }}
          onChange={(value) =>
            props.onChange(dimension === "hasPage" ? { hasPage: value } : { hasChapter: value })
          }
          value={props.draft[dimension]}
        />
      );
    case "reading":
      return <ReadingField {...props} />;
    case "series":
      return (
        <FacetField
          dimension="series"
          facets={props.facets}
          onValueChange={(series) => props.onChange({ series })}
          options={props.facets.data?.options.series ?? []}
          stableOptions={props.facets.stableOptions?.series}
          value={props.draft.series}
        />
      );
    case "status":
      return <StatusField {...props} />;
    default:
      return assertNever(dimension);
  }
}

function FacetField({
  dimension,
  facets,
  label,
  onValueChange,
  options,
  resolveLabel,
  stableOptions,
  value,
}: FacetFieldProps) {
  const t = useTranslations("notes.archive.advancedFilters");
  const tFilters = useTranslations("common.filters");
  const tCommon = useTranslations("common");

  function fallbackLabel(): string {
    if (facets.status === "pending") return tCommon("loading");
    return tFilters(`unavailable.${UNAVAILABLE_LABEL_KEY[dimension]}`);
  }

  return (
    <FacetMultiselect
      emptyText={t(`fields.${dimension}.empty`)}
      fallbackLabel={fallbackLabel}
      label={label ?? t(`sections.${dimension}`)}
      onRetry={facets.onRetry}
      onValueChange={onValueChange}
      options={withSelectedFacetOptions({
        countsKnown: facets.countsKnown,
        fallbackLabel,
        options,
        optionsComplete: true,
        resolveLabel,
        selected: value,
        stableOptions,
      })}
      placeholder={t(`fields.${dimension}.placeholder`)}
      resolveLabel={resolveLabel}
      searchPlaceholder={t(`fields.${dimension}.search`)}
      selectedText={(count) => t("selected", { count })}
      status={facets.status}
      value={value}
    />
  );
}

function GenreField({ draft, facets, onChange }: DimensionFieldProps) {
  const genres = useGenres();
  const nameByKey = new Map((genres.data ?? []).map((genre) => [genre.key, genre.name]));

  return (
    <FacetField
      dimension="genre"
      facets={facets}
      onValueChange={(genre) => onChange({ genre })}
      options={(facets.data?.options.genre ?? []).map((option) => ({
        ...option,
        label: nameByKey.get(option.value) ?? option.label,
      }))}
      resolveLabel={(key) => nameByKey.get(key)}
      value={draft.genre}
    />
  );
}

function ReadingField({ draft, onChange }: DimensionFieldProps) {
  const tReading = useTranslations("series.readingFilter");

  return (
    <ChipGroup
      mode="multi"
      onValueChange={(next) =>
        onChange({
          reading: SeriesReadingStateSchema.options.filter((option) => next.includes(option)),
        })
      }
      options={SeriesReadingStateSchema.options.map((option) => ({
        label: tReading(option),
        value: option,
      }))}
      size="sm"
      value={draft.reading}
    />
  );
}

function StatusField({ draft, onChange }: DimensionFieldProps) {
  const tStatus = useTranslations("series.status");

  return (
    <ChipGroup
      mode="multi"
      onValueChange={(next) =>
        onChange({
          status: SeriesStatusSchema.options.filter((option) => next.includes(option)),
        })
      }
      options={SeriesStatusSchema.options.map((option) => ({
        label: tStatus(option),
        value: option,
      }))}
      size="sm"
      value={draft.status}
    />
  );
}
