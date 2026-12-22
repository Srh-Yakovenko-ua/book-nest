"use client";

import { TAG_COLOR_DEFAULT } from "@app/shared";
import { Command as CommandPrimitive } from "cmdk";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { PickerRetryItem } from "@/components/picker-status";
import { TagChip, TagChipRemoveButton } from "@/components/tag-chip";
import { CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll";

import { useSelectedTagsLookup, useTagsSearch } from "../api/use-tags-search";
import { resolveLookup } from "../model/resolve-lookup";
import { LookupStatus } from "./lookup-status";

const SEARCH_DEBOUNCE_MS = 250;

export type TagSelection = {
  id: string;
  name: string;
};

type LibraryTagFilterProps = {
  emptyLabel: string;
  id: string;
  label: string;
  onAdd: (tag: TagSelection) => void;
  onRemove: (id: string) => void;
  placeholder: string;
  removeLabel: (name: string) => string;
  resolveName: (id: string) => string | undefined;
  searchingLabel: string;
  suggestionsHeading: string;
  value: string[];
};

export function LibraryTagFilter({
  emptyLabel,
  id,
  label,
  onAdd,
  onRemove,
  placeholder,
  removeLabel,
  resolveName,
  searchingLabel,
  suggestionsHeading,
  value,
}: LibraryTagFilterProps) {
  const tCommon = useTranslations("common");
  const tUnavailable = useTranslations("common.filters.unavailable");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLDivElement>(null);
  const debouncedQuery = useDebouncedValue(query, SEARCH_DEBOUNCE_MS);
  const search = useTagsSearch(debouncedQuery);
  const tags = search.data ?? [];
  const lookup = resolveLookup({
    debouncedTerm: debouncedQuery,
    itemCount: tags.length,
    query: search,
    term: query,
  });

  const selectedTags = useSelectedTagsLookup(value);
  const selected = new Set(value);
  const suggestions = tags.filter((tag) => !selected.has(tag.id));
  const { onScroll, scrollRef } = useInfiniteScroll({
    hasNextPage: lookup.hasNextPage,
    isFetchingNextPage: lookup.isFetchingNextPage,
    itemCount: suggestions.length,
    onLoadMore: lookup.fetchNextPage,
  });

  function add(tag: TagSelection) {
    onAdd(tag);
  }

  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) setQuery("");
  }

  return (
    <div className="flex flex-col gap-2">
      <CommandPrimitive label={label} shouldFilter={false}>
        <Popover onOpenChange={changeOpen} open={open}>
          <PopoverAnchor asChild>
            <div className="relative flex items-center" ref={anchorRef}>
              <CommandPrimitive.Input
                autoComplete="off"
                className="h-10 w-full rounded-md border border-input bg-field px-3 text-base text-foreground transition-colors outline-none placeholder:text-muted-foreground hover:border-accent-border focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 max-sm:h-11 md:text-sm"
                id={id}
                onClick={() => setOpen(true)}
                onFocus={() => setOpen(true)}
                onValueChange={(next) => {
                  setQuery(next);
                  setOpen(true);
                }}
                placeholder={placeholder}
                value={query}
              />
            </div>
          </PopoverAnchor>
          <PopoverContent
            align="start"
            className="w-(--radix-popover-trigger-width) max-w-(--radix-popover-content-available-width) gap-0 p-1"
            onInteractOutside={(event) => {
              const target = event.detail.originalEvent.target;
              if (target instanceof Node && anchorRef.current?.contains(target)) {
                event.preventDefault();
              }
            }}
            onOpenAutoFocus={(event) => event.preventDefault()}
            sideOffset={6}
          >
            <CommandList onScroll={onScroll} ref={scrollRef}>
              {suggestions.length > 0 ? (
                <CommandGroup heading={suggestionsHeading}>
                  {suggestions.map((tag) => (
                    <CommandItem
                      className="cursor-pointer [&>svg:last-child]:hidden"
                      disabled={lookup.isStale}
                      key={tag.id}
                      onSelect={() => add({ id: tag.id, name: tag.name })}
                      value={tag.id}
                    >
                      <TagChip className="py-0.5 text-xs" color={tag.color} name={tag.name} />
                    </CommandItem>
                  ))}
                </CommandGroup>
              ) : null}
              {lookup.hasFailed ? <PickerRetryItem onRetry={lookup.retry} /> : null}
            </CommandList>
            <LookupStatus
              emptyText={emptyLabel}
              hasOptions={suggestions.length > 0}
              loadingText={searchingLabel}
              lookup={lookup}
            />
          </PopoverContent>
        </Popover>
      </CommandPrimitive>
      {value.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {value.map((tagId) => {
            const tag = selectedTags.tags.get(tagId);
            const name =
              tag?.name ??
              resolveName(tagId) ??
              (selectedTags.isPending ? tCommon("loading") : tUnavailable("tag"));
            return (
              <TagChip
                className="py-1 pr-1.5 text-[0.8125rem]"
                color={tag?.color ?? TAG_COLOR_DEFAULT}
                key={tagId}
                name={name}
                trailing={
                  <TagChipRemoveButton label={removeLabel(name)} onClick={() => onRemove(tagId)} />
                }
              />
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
