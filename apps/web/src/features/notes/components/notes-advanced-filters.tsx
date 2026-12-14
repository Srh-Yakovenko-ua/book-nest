"use client";

import type { Nullable } from "@app/shared";

import { SeriesReadingStateSchema, SeriesStatusSchema } from "@app/shared";
import { useTranslations } from "next-intl";
import { useState } from "react";

import type { FacetOption } from "@/components/facet-multiselect";

import { FacetMultiselect } from "@/components/facet-multiselect";
import { UiIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChipGroup } from "@/components/ui/chip-group";
import { FilterSection } from "@/components/ui/filter-panel";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useGenres } from "@/features/genres";
import { assertNever } from "@/lib/assert-never";
import { cn } from "@/lib/utils";

import type { NotesArchiveFacets } from "../api/use-notes-facets";
import type {
  NotesArchiveConfig,
  NotesArchiveDimension,
  NotesFacetDimension,
  NotesPresenceDimension,
} from "../model/notes-archive-config";
import type { NotesAdvancedValues } from "../model/notes-archive-query";

import { notesSectionKey } from "../model/notes-archive-config";
import { NOTES_ARCHIVE } from "../model/notes-archive-query";
import {
  categorySelectionLabel,
  customCategorySelectionValue,
  fromCategorySelectionValues,
  standardCategorySelectionValue,
  toCategorySelectionValues,
} from "../model/notes-category-selection";
import { withSelectedFacetOptions } from "../model/notes-stable-facet-options";

const PRESENCE_OPTIONS = ["any", "yes", "no"] as const;

type DimensionFieldProps = {
  config: NotesArchiveConfig;
  draft: NotesAdvancedValues;
  facets: NotesArchiveFacets | undefined;
  onChange: (patch: Partial<NotesAdvancedValues>) => void;
  stableOptions: NotesStableFacetOptions | undefined;
};

type NotesAdvancedFiltersProps = {
  activeCount: number;
  config: NotesArchiveConfig;
  description?: string;
  facets: NotesArchiveFacets | undefined;
  onApply: (values: NotesAdvancedValues) => void;
  onDraftChange?: (draft: Nullable<NotesAdvancedValues>) => void;
  onReset?: () => void;
  stableOptions?: NotesStableFacetOptions;
  values: NotesAdvancedValues;
};

type NotesStableFacetOptions = {
  characterLabel: (characterId: string) => string;
  countsKnown: boolean;
};

type Presence = (typeof PRESENCE_OPTIONS)[number];

export function NotesAdvancedFilters({
  activeCount,
  config,
  description,
  facets,
  onApply,
  onDraftChange,
  onReset,
  stableOptions,
  values,
}: NotesAdvancedFiltersProps) {
  const t = useTranslations("notes.archive.advancedFilters");
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<NotesAdvancedValues>(values);
  const [isDraftReset, setDraftReset] = useState(false);

  function changeDraft(next: NotesAdvancedValues) {
    setDraft(next);
    onDraftChange?.(next);
  }

  function patchDraft(patch: Partial<NotesAdvancedValues>) {
    changeDraft({ ...draft, ...patch });
  }

  function resetDraft() {
    changeDraft(NOTES_ARCHIVE.emptyDimensions);
    setDraftReset(true);
  }

  function openSheet() {
    changeDraft(values);
    setDraftReset(false);
    setOpen(true);
  }

  function closeSheet() {
    setOpen(false);
    onDraftChange?.(null);
  }

  function applyDraft() {
    onApply(draft);
    if (isDraftReset) onReset?.();
    closeSheet();
  }

  return (
    <Sheet
      onOpenChange={(next) => {
        if (next) openSheet();
        else closeSheet();
      }}
      open={open}
    >
      <SheetTrigger asChild>
        <Button
          className={cn("h-10", activeCount > 0 ? "max-sm:px-2.5" : "max-sm:w-10 max-sm:px-0")}
          type="button"
          variant="secondary"
        >
          <UiIcon name="funnel" size={16} />
          <span className="max-sm:sr-only">{t("trigger")}</span>
          {activeCount > 0 ? (
            <Badge className="ml-0.5" variant="secondary">
              {activeCount}
            </Badge>
          ) : null}
        </Button>
      </SheetTrigger>
      <SheetContent className="gap-0 data-[side=right]:w-full sm:max-w-md" side="right">
        <SheetHeader>
          <SheetTitle>{t("title")}</SheetTitle>
          <SheetDescription>{description ?? t("description")}</SheetDescription>
        </SheetHeader>

        <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-5 py-4">
          {config.dimensions.map((dimension) => (
            <FilterSection
              key={dimension}
              title={t(`sections.${notesSectionKey(config, dimension)}`)}
            >
              <DimensionField
                config={config}
                dimension={dimension}
                draft={draft}
                facets={facets}
                onChange={patchDraft}
                stableOptions={stableOptions}
              />
            </FilterSection>
          ))}
        </div>

        <SheetFooter className="border-t">
          <Button onClick={resetDraft} type="button" variant="ghost">
            {t("clear")}
          </Button>
          <Button onClick={applyDraft} type="button">
            {t("apply")}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function CategoryField({ draft, facets, onChange, stableOptions }: DimensionFieldProps) {
  const t = useTranslations("notes.archive.advancedFilters");
  const tCategories = useTranslations("notes.categories");
  const selected = toCategorySelectionValues(draft);

  function resolveLabel(value: string): string | undefined {
    return categorySelectionLabel(value, {
      custom: (custom) => tCategories("custom", { value: custom }),
      standard: (category) => tCategories(category),
    });
  }

  const contextualOptions: FacetOption[] = [
    ...(facets?.categories ?? []).map(({ category, count }) => ({
      count,
      label: tCategories(category),
      value: standardCategorySelectionValue(category),
    })),
    ...(facets?.customCategories ?? []).map(({ count, value }) => ({
      count,
      label: tCategories("custom", { value }),
      value: customCategorySelectionValue(value),
    })),
  ];
  const options =
    stableOptions === undefined
      ? contextualOptions
      : withSelectedFacetOptions({
          countsKnown: stableOptions.countsKnown,
          labelOf: (value) => resolveLabel(value) ?? value,
          options: contextualOptions,
          selected,
        });

  return (
    <FacetMultiselect
      emptyText={t("fields.category.empty")}
      label={t("sections.category")}
      onValueChange={(next) => onChange(fromCategorySelectionValues(next))}
      options={options}
      placeholder={t("fields.category.placeholder")}
      resolveLabel={resolveLabel}
      searchPlaceholder={t("fields.category.search")}
      selectedText={(count) => t("selected", { count })}
      value={selected}
    />
  );
}

function CharacterField({ config, draft, facets, onChange, stableOptions }: DimensionFieldProps) {
  const t = useTranslations("notes.archive.advancedFilters");
  const sectionKey = notesSectionKey(config, "character");
  const contextualOptions = facets?.options.character ?? [];

  return (
    <div className="flex flex-col gap-1.5">
      <FacetField
        dimension="character"
        label={t(`sections.${sectionKey}`)}
        onValueChange={(character) => onChange({ character })}
        options={
          stableOptions === undefined
            ? contextualOptions
            : withSelectedFacetOptions({
                countsKnown: stableOptions.countsKnown,
                labelOf: stableOptions.characterLabel,
                options: contextualOptions,
                selected: draft.character,
              })
        }
        resolveLabel={stableOptions?.characterLabel}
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
  switch (dimension) {
    case "author":
      return (
        <FacetField
          dimension="author"
          onValueChange={(author) => props.onChange({ author })}
          options={props.facets?.options.author ?? []}
          value={props.draft.author}
        />
      );
    case "book":
      return (
        <FacetField
          dimension="book"
          onValueChange={(book) => props.onChange({ book })}
          options={props.facets?.options.book ?? []}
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
        <PresenceField
          dimension={dimension}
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
          onValueChange={(series) => props.onChange({ series })}
          options={props.facets?.options.series ?? []}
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
  label,
  onValueChange,
  options,
  resolveLabel,
  value,
}: {
  dimension: NotesFacetDimension;
  label?: string;
  onValueChange: (next: string[]) => void;
  options: FacetOption[];
  resolveLabel?: (value: string) => string | undefined;
  value: string[];
}) {
  const t = useTranslations("notes.archive.advancedFilters");

  return (
    <FacetMultiselect
      emptyText={t(`fields.${dimension}.empty`)}
      label={label ?? t(`sections.${dimension}`)}
      onValueChange={onValueChange}
      options={options}
      placeholder={t(`fields.${dimension}.placeholder`)}
      resolveLabel={resolveLabel}
      searchPlaceholder={t(`fields.${dimension}.search`)}
      selectedText={(count) => t("selected", { count })}
      value={value}
    />
  );
}

function flagToPresence(flag: Nullable<boolean>): Presence {
  if (flag === null) return "any";
  return flag ? "yes" : "no";
}

function GenreField({ draft, facets, onChange }: DimensionFieldProps) {
  const genres = useGenres();
  const nameByKey = new Map((genres.data ?? []).map((genre) => [genre.key, genre.name]));

  return (
    <FacetField
      dimension="genre"
      onValueChange={(genre) => onChange({ genre })}
      options={(facets?.options.genre ?? []).map((option) => ({
        ...option,
        label: nameByKey.get(option.value) ?? option.label,
      }))}
      resolveLabel={(key) => nameByKey.get(key)}
      value={draft.genre}
    />
  );
}

function PresenceField({
  dimension,
  onChange,
  value,
}: {
  dimension: NotesPresenceDimension;
  onChange: (value: Nullable<boolean>) => void;
  value: Nullable<boolean>;
}) {
  const t = useTranslations("notes.archive.advancedFilters");

  return (
    <ChipGroup
      label={t(`sections.${dimension}`)}
      mode="single"
      onValueChange={(next) => {
        const match = PRESENCE_OPTIONS.find((option) => option === next);
        if (match !== undefined) onChange(presenceToFlag(match));
      }}
      options={PRESENCE_OPTIONS.map((option) => ({
        label: t(`presence.${option}`),
        value: option,
      }))}
      size="sm"
      value={flagToPresence(value)}
    />
  );
}

function presenceToFlag(presence: Presence): Nullable<boolean> {
  switch (presence) {
    case "any":
      return null;
    case "no":
      return false;
    case "yes":
      return true;
    default:
      return assertNever(presence);
  }
}

function ReadingField({ draft, onChange }: DimensionFieldProps) {
  const t = useTranslations("notes.archive.advancedFilters");
  const tReading = useTranslations("series.readingFilter");

  return (
    <ChipGroup
      label={t("sections.reading")}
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
  const t = useTranslations("notes.archive.advancedFilters");
  const tStatus = useTranslations("series.status");

  return (
    <ChipGroup
      label={t("sections.status")}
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
