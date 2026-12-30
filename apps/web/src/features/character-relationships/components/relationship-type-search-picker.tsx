"use client";

import type { CatalogRelationshipType, Nullable, RelationshipType } from "@app/shared";
import type { Ref } from "react";

import { ChevronsUpDown, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { ChipGroup } from "@/components/ui/chip-group";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { FIELD_TRIGGER_BORDER } from "@/components/ui/field-trigger-border";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll";
import { pressButtonOnEnter } from "@/lib/command-keys";
import { cn } from "@/lib/utils";

import type {
  RelationshipTypeCategoryFilter,
  RelationshipTypeOption,
  StandardRelationshipCategory,
} from "../model/relationship-type-options";

import {
  filterRelationshipTypeOptions,
  findRelationshipTypeOption,
  RELATIONSHIP_TYPE_PICKER,
  toRelationshipTypeCategoryFilter,
} from "../model/relationship-type-options";
import { useRelationshipLabels } from "../model/use-relationship-labels";
import { useRelationshipTypeOptionText } from "../model/use-relationship-type-option-text";

type RelationshipTypeSearchPickerProps = {
  describedBy?: string;
  id: string;
  invalid: boolean;
  onBlur: () => void;
  onCustomTypeStart: () => void;
  onTypeChange: (type: CatalogRelationshipType) => void;
  preferInitialFocus?: boolean;
  ref?: Ref<HTMLButtonElement>;
  value: Nullable<RelationshipType>;
};

type TypeOptionGroup = {
  category: StandardRelationshipCategory;
  options: RelationshipTypeOption[];
};

const TYPE_SEARCH = {
  portionSize: 12,
} as const;

export function RelationshipTypeSearchPicker({
  describedBy,
  id,
  invalid,
  onBlur,
  onCustomTypeStart,
  onTypeChange,
  preferInitialFocus = true,
  ref,
  value,
}: RelationshipTypeSearchPickerProps) {
  const t = useTranslations("relationships.editor.type");
  const labels = useRelationshipLabels();
  const optionText = useRelationshipTypeOptionText();
  const [open, setOpen] = useState(false);
  const isLeavingForCustomType = useRef(false);
  const selectedOption = findRelationshipTypeOption(value);

  function toggle(next: boolean) {
    setOpen(next);
    if (!next) onBlur();
  }

  function pick(option: RelationshipTypeOption) {
    onTypeChange(option.type);
    toggle(false);
  }

  function startCustomType() {
    isLeavingForCustomType.current = true;
    onCustomTypeStart();
    toggle(false);
  }

  function triggerLabel(): string {
    if (value === null) return t("placeholder");
    return selectedOption === null ? labels.type(value) : optionText.label(selectedOption);
  }

  return (
    <Popover onOpenChange={toggle} open={open}>
      <PopoverTrigger asChild>
        <Button
          aria-describedby={describedBy}
          aria-expanded={open}
          aria-invalid={invalid}
          className={cn(
            "h-auto min-h-11 w-full justify-between gap-2 px-3 py-2 text-left font-normal whitespace-normal sm:min-h-10",
            FIELD_TRIGGER_BORDER,
          )}
          data-relationship-autofocus={preferInitialFocus ? "" : undefined}
          id={id}
          ref={ref}
          role="combobox"
          type="button"
          variant="outline"
        >
          <span className={cn("min-w-0 wrap-anywhere", value === null && "text-muted-foreground")}>
            {triggerLabel()}
          </span>
          <ChevronsUpDown aria-hidden className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="max-h-(--radix-popover-content-available-height) w-(--radix-popover-trigger-width) p-0"
        onCloseAutoFocus={(event) => {
          if (!isLeavingForCustomType.current) return;
          isLeavingForCustomType.current = false;
          event.preventDefault();
        }}
      >
        <TypeSearchPanel
          onCustomTypeStart={startCustomType}
          onPick={pick}
          selectedType={selectedOption?.type ?? null}
        />
      </PopoverContent>
    </Popover>
  );
}

function groupByCategory(options: readonly RelationshipTypeOption[]): TypeOptionGroup[] {
  return RELATIONSHIP_TYPE_PICKER.categories
    .map((category) => ({
      category,
      options: options.filter((option) => option.category === category),
    }))
    .filter((group) => group.options.length > 0);
}

function TypeResults({
  category,
  onPick,
  options,
  selectedType,
}: {
  category: RelationshipTypeCategoryFilter;
  onPick: (option: RelationshipTypeOption) => void;
  options: readonly RelationshipTypeOption[];
  selectedType: Nullable<CatalogRelationshipType>;
}) {
  const t = useTranslations("relationships.editor.type");
  const labels = useRelationshipLabels();
  const optionText = useRelationshipTypeOptionText();
  const [visibleCount, setVisibleCount] = useState<number>(TYPE_SEARCH.portionSize);
  const visibleOptions = options.slice(0, visibleCount);
  const showsCategoryHeadings = category === RELATIONSHIP_TYPE_PICKER.allCategories;
  const { onScroll, scrollRef } = useInfiniteScroll({
    hasNextPage: visibleCount < options.length,
    isFetchingNextPage: false,
    itemCount: visibleOptions.length,
    onLoadMore: () => setVisibleCount((count) => count + TYPE_SEARCH.portionSize),
  });

  return (
    <CommandList label={t("results")} onScroll={onScroll} ref={scrollRef}>
      <CommandEmpty>{t("empty")}</CommandEmpty>
      {groupByCategory(visibleOptions).map((group) => (
        <CommandGroup
          heading={showsCategoryHeadings ? labels.category(group.category) : undefined}
          key={group.category}
        >
          {group.options.map((option) => (
            <CommandItem
              className="min-h-11 cursor-pointer sm:min-h-0"
              data-checked={option.type === selectedType}
              key={option.type}
              onSelect={() => onPick(option)}
              value={option.type}
            >
              <span className="min-w-0 flex-1 wrap-anywhere">{optionText.label(option)}</span>
            </CommandItem>
          ))}
        </CommandGroup>
      ))}
    </CommandList>
  );
}

function TypeSearchPanel({
  onCustomTypeStart,
  onPick,
  selectedType,
}: {
  onCustomTypeStart: () => void;
  onPick: (option: RelationshipTypeOption) => void;
  selectedType: Nullable<CatalogRelationshipType>;
}) {
  const t = useTranslations("relationships.editor.type");
  const labels = useRelationshipLabels();
  const optionText = useRelationshipTypeOptionText();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<RelationshipTypeCategoryFilter>(
    RELATIONSHIP_TYPE_PICKER.allCategories,
  );
  const options = filterRelationshipTypeOptions({
    category,
    query,
    searchTermsOf: optionText.searchTerms,
  });

  return (
    <Command label={t("search")} onKeyDown={pressButtonOnEnter} shouldFilter={false}>
      <CommandInput
        onValueChange={(next) => {
          setQuery(next);
          setCategory(RELATIONSHIP_TYPE_PICKER.allCategories);
        }}
        placeholder={t("search")}
        value={query}
      />
      <ChipGroup
        className="shrink-0 px-1 pt-2 pb-1 max-sm:flex-nowrap max-sm:overflow-x-auto"
        label={t("category")}
        mode="single"
        onValueChange={(next) => {
          const parsed = toRelationshipTypeCategoryFilter(next);
          if (parsed !== null) setCategory(parsed);
        }}
        options={[
          { label: t("allCategories"), value: RELATIONSHIP_TYPE_PICKER.allCategories },
          ...RELATIONSHIP_TYPE_PICKER.categories.map((option) => ({
            label: labels.category(option),
            value: option,
          })),
        ]}
        size="sm"
        value={category}
      />
      <TypeResults
        category={category}
        key={`${category}:${query.trim()}`}
        onPick={onPick}
        options={options}
        selectedType={selectedType}
      />
      <div className="border-t border-border p-1">
        <Button
          className="w-full justify-start max-sm:min-h-11"
          onClick={onCustomTypeStart}
          size="card"
          type="button"
          variant="ghost"
        >
          <Plus aria-hidden />
          {t("ownType")}
        </Button>
      </div>
    </Command>
  );
}
