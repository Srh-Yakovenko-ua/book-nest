"use client";

import type { SeriesView } from "@app/shared";

import { normalizeName } from "@app/shared";
import { Command as CommandPrimitive } from "cmdk";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { UiIcon } from "@/components/icons";
import { PickerRetryItem } from "@/components/picker-status";
import { Spinner } from "@/components/spinner";
import { CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { pressButtonOnEnter } from "@/lib/command-keys";
import { cn } from "@/lib/utils";

import type { AuthorSelection, SeriesSelection } from "../model/create-book-form";

import { useSeriesSearch } from "../api/use-series-search";
import { resolveLookup } from "../model/resolve-lookup";
import { toExistingSeriesSelection } from "../model/series-selection";
import { LookupStatus } from "./lookup-status";

type SeriesAutocompleteProps = {
  authorSelections: AuthorSelection[];
  describedBy?: string;
  id: string;
  invalid: boolean;
  label: string;
  onChange: (selection: null | SeriesSelection) => void;
  onCreateRequest: (name: string) => void;
  placeholder: string;
  value: null | SeriesSelection;
};

const SEARCH_DEBOUNCE_MS = 250;

export function SeriesAutocomplete({
  authorSelections,
  describedBy,
  id,
  invalid,
  label,
  onChange,
  onCreateRequest,
  placeholder,
  value,
}: SeriesAutocompleteProps) {
  const t = useTranslations("books");
  const tStatus = useTranslations("series.status");
  const [query, setQuery] = useState(value?.name ?? "");
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLDivElement>(null);
  const [trackedValue, setTrackedValue] = useState(value);
  const debouncedQuery = useDebouncedValue(query, SEARCH_DEBOUNCE_MS);

  if (value !== trackedValue) {
    setTrackedValue(value);
    setQuery(value?.name ?? "");
  }

  const catalogAuthorIds = authorSelections.flatMap((author) =>
    author.kind === "catalog" ? [author.id] : [],
  );
  const selectedAuthorNames = authorSelections
    .filter((author) => author.kind === "catalog")
    .map((author) => author.name)
    .join(", ");
  const hasAuthorFilter = catalogAuthorIds.length > 0;

  const { items: series, query: search } = useSeriesSearch({
    authorIds: catalogAuthorIds,
    search: debouncedQuery,
  });
  const lookup = resolveLookup({
    debouncedTerm: debouncedQuery,
    itemCount: series.length,
    query: search,
    term: query,
  });

  const authorSeries = series.filter((item) => item.authors.length > 0);
  const authorlessSeries = series.filter((item) => item.authors.length === 0);

  const trimmedQuery = query.trim();
  const hasExactMatch = series.some(
    (item) => normalizeName(item.name) === normalizeName(trimmedQuery),
  );
  const showCreateOption = trimmedQuery === "" || (lookup.isEveryMatchLoaded && !hasExactMatch);

  function pickExisting(item: SeriesView) {
    onChange(toExistingSeriesSelection(item));
    restoreQuery();
    setOpen(false);
  }

  function seriesOption(item: SeriesView, options: { showAuthors: boolean }) {
    const authorNames = item.authors.map((author) => author.name).join(", ");
    return (
      <CommandItem
        className="cursor-pointer max-md:min-h-11"
        disabled={lookup.isStale}
        key={item.id}
        onSelect={() => pickExisting(item)}
        value={item.id}
      >
        <UiIcon className="shrink-0 text-muted-foreground" name="library" size={16} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate">{item.name}</span>
          {options.showAuthors && authorNames.length > 0 ? (
            <span className="truncate text-xs text-muted-foreground">{authorNames}</span>
          ) : null}
        </span>
        <span className="ml-auto shrink-0 text-xs text-muted-foreground">
          {tStatus(item.status)}
        </span>
      </CommandItem>
    );
  }

  function restoreQuery() {
    if (value !== null) setQuery(value.name);
  }

  function changeOpen(next: boolean) {
    setOpen(next);
    if (next) return;
    if (trimmedQuery === "" && value !== null) {
      onChange(null);
      return;
    }
    restoreQuery();
  }

  function requestCreate() {
    restoreQuery();
    setOpen(false);
    onCreateRequest(trimmedQuery);
  }

  function handleClear() {
    onChange(null);
    setQuery("");
    setOpen(false);
  }

  const showClear = value !== null || query.length > 0;

  return (
    <CommandPrimitive label={label} onKeyDown={pressButtonOnEnter} shouldFilter={false}>
      <Popover onOpenChange={changeOpen} open={open}>
        <PopoverAnchor asChild>
          <div className="relative flex items-center" ref={anchorRef}>
            <UiIcon
              aria-hidden
              className={cn(
                "pointer-events-none absolute left-3",
                invalid ? "text-destructive" : "text-muted-foreground",
              )}
              name="library"
              size={18}
            />
            <CommandPrimitive.Input
              aria-describedby={describedBy}
              aria-invalid={invalid}
              autoComplete="off"
              className={cn(
                "h-10 w-full rounded-md border border-input bg-field pl-10 text-base text-foreground transition-colors outline-none placeholder:text-muted-foreground hover:border-accent-border focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 max-md:h-11 md:text-sm",
                showClear ? "pr-10 max-md:pr-12" : "pr-3",
                invalid &&
                  "border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20",
              )}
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
            {showClear ? (
              <button
                aria-label={t("fields.clear")}
                className="absolute right-2 grid size-6 cursor-pointer place-items-center rounded-md border border-transparent text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none max-md:right-0.5 max-md:size-11"
                onClick={handleClear}
                type="button"
              >
                <UiIcon name="x" size={16} />
              </button>
            ) : null}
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
          <CommandList>
            {hasAuthorFilter ? (
              <>
                {authorSeries.length > 0 ? (
                  <CommandGroup
                    heading={t("series.authorHeading", { name: selectedAuthorNames })}
                    variant="sectioned"
                  >
                    {authorSeries.map((item) => seriesOption(item, { showAuthors: true }))}
                  </CommandGroup>
                ) : null}
                {authorlessSeries.length > 0 ? (
                  <CommandGroup heading={t("series.noAuthorHeading")} variant="sectioned">
                    {authorlessSeries.map((item) => seriesOption(item, { showAuthors: true }))}
                  </CommandGroup>
                ) : null}
              </>
            ) : series.length > 0 ? (
              <CommandGroup heading={t("series.yourSeries")} variant="sectioned">
                {series.map((item) => seriesOption(item, { showAuthors: true }))}
              </CommandGroup>
            ) : null}
            {lookup.hasFailed ? <PickerRetryItem onRetry={lookup.retry} /> : null}
            {lookup.hasNextPage ? (
              <CommandGroup>
                <CommandItem
                  className="cursor-pointer justify-center text-sm text-muted-foreground max-md:min-h-11"
                  disabled={lookup.isFetchingNextPage}
                  onSelect={lookup.fetchNextPage}
                  value="__load_more__"
                >
                  {lookup.isFetchingNextPage ? (
                    <Spinner />
                  ) : (
                    <UiIcon name="chevron-down" size={16} />
                  )}
                  {lookup.isFetchingNextPage ? t("series.searching") : t("series.loadMore")}
                </CommandItem>
              </CommandGroup>
            ) : null}
            {showCreateOption ? (
              <CommandGroup heading={t("series.createHeading")} variant="sectioned">
                <CommandItem
                  className="cursor-pointer max-md:min-h-11"
                  onSelect={requestCreate}
                  value="__create__"
                >
                  <UiIcon className="text-primary" name="plus" size={16} />
                  <span className="min-w-0 truncate">
                    {trimmedQuery.length > 0
                      ? t("series.createAction", { name: trimmedQuery })
                      : t("series.createNew")}
                  </span>
                </CommandItem>
              </CommandGroup>
            ) : null}
          </CommandList>
          <LookupStatus
            emptyText={showCreateOption ? null : t("series.empty")}
            hasOptions={series.length > 0}
            loadingText={t("series.searching")}
            lookup={lookup}
          />
        </PopoverContent>
      </Popover>
    </CommandPrimitive>
  );
}
