"use client";

import type { AuthorView, Nullable } from "@app/shared";

import { BOOK_AUTHORS_MAX, normalizeName, TaxonomyNameSchema } from "@app/shared";
import { Command as CommandPrimitive } from "cmdk";
import { useTranslations } from "next-intl";
import { type KeyboardEvent, type RefObject, useRef, useState } from "react";

import { UiIcon } from "@/components/icons";
import { PickerRetryItem } from "@/components/picker-status";
import { CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll";
import { pressButtonOnEnter } from "@/lib/command-keys";
import { cn } from "@/lib/utils";

import { useAuthorOptions } from "../api/use-author-options";
import { useRecentAuthors } from "../api/use-recent-authors";
import { type AuthorSelection } from "../model/create-book-form";
import { resolveLookup } from "../model/resolve-lookup";
import { LookupStatus } from "./lookup-status";

const SEARCH_DEBOUNCE_MS = 250;
const MIN_CREATE_LENGTH = 2;
const SUGGESTION_LIMIT = 8;

type AuthorsFieldProps = {
  describedBy?: string;
  inputRef: RefObject<Nullable<HTMLInputElement>>;
  invalid: boolean;
  isReadOnly?: boolean;
  onChange: (next: AuthorSelection[]) => void;
  value: AuthorSelection[];
};

export function AuthorsField({
  describedBy,
  inputRef,
  invalid,
  isReadOnly = false,
  onChange,
  value,
}: AuthorsFieldProps) {
  const t = useTranslations("books");
  const [draft, setDraft] = useState("");
  const [isDraftPicked, setIsDraftPicked] = useState(false);
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLDivElement>(null);
  const debouncedDraft = useDebouncedValue(draft, SEARCH_DEBOUNCE_MS);
  const recent = useRecentAuthors();
  const { items: allAuthors, query: search } = useAuthorOptions(debouncedDraft);
  const lookup = resolveLookup({
    debouncedTerm: debouncedDraft,
    itemCount: allAuthors.length,
    query: search,
    term: draft,
  });
  const { onScroll, scrollRef } = useInfiniteScroll({
    hasNextPage: lookup.hasNextPage,
    isFetchingNextPage: lookup.isFetchingNextPage,
    itemCount: allAuthors.length,
    onLoadMore: lookup.fetchNextPage,
  });

  const atMax = value.length >= BOOK_AUTHORS_MAX;
  const trimmedDraft = draft.trim();
  const query = normalizeName(draft);
  const selectedIds = new Set(
    value.flatMap((author) => (author.kind === "catalog" ? [author.id] : [])),
  );
  const selectedNames = new Set(value.map((author) => normalizeName(author.name)));

  function isSelectedCatalog(author: AuthorView) {
    return selectedIds.has(author.id);
  }

  function matchesQuery(name: string) {
    return query.length === 0 || name.toLowerCase().includes(query);
  }

  const recentOptions = (recent.data ?? [])
    .filter((author) => !isSelectedCatalog(author) && matchesQuery(author.name))
    .slice(0, SUGGESTION_LIMIT);
  const recentIds = new Set(recentOptions.map((author) => author.id));
  const allOptions = allAuthors.filter(
    (author) => !isSelectedCatalog(author) && !recentIds.has(author.id),
  );

  const exactMatchExists = [...(recent.data ?? []), ...allAuthors].some(
    (author) => normalizeName(author.name) === query,
  );
  const draftIsValidCustom = TaxonomyNameSchema.safeParse(trimmedDraft).success;
  const draftIsNewAuthor =
    trimmedDraft.length >= MIN_CREATE_LENGTH &&
    draftIsValidCustom &&
    lookup.isEveryMatchLoaded &&
    !selectedNames.has(query) &&
    !exactMatchExists;

  const hasOptions = recentOptions.length > 0 || allOptions.length > 0;

  function addCatalog(author: AuthorView) {
    if (atMax || selectedIds.has(author.id)) return;
    onChange([...value, { id: author.id, kind: "catalog", name: author.name }]);
    if (value.length + 1 >= BOOK_AUTHORS_MAX) {
      setDraft("");
      return;
    }
    setIsDraftPicked(true);
    inputRef.current?.select();
  }

  function addCustom() {
    if (atMax || !draftIsNewAuthor) return;
    onChange([...value, { kind: "custom", name: trimmedDraft }]);
    setDraft("");
  }

  function removeAt(index: number) {
    onChange(value.filter((_, position) => position !== index));
  }

  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next && isDraftPicked) setDraft("");
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (isReadOnly) return;
    if (event.key === "Backspace" && draft === "" && value.length > 0) {
      event.preventDefault();
      removeAt(value.length - 1);
    }
  }

  function authorItem({ author, isLocked }: { author: AuthorView; isLocked: boolean }) {
    return (
      <CommandItem
        className="cursor-pointer items-start max-md:min-h-11"
        disabled={isLocked}
        key={author.id}
        onSelect={() => addCatalog(author)}
        value={author.id}
      >
        <UiIcon className="shrink-0 text-muted-foreground" name="user" size={16} />
        <span className="min-w-0 break-words whitespace-normal">{author.name}</span>
        {author.isCustom ? (
          <span className="shrink-0 text-xs text-muted-foreground">{t("author.customBadge")}</span>
        ) : null}
      </CommandItem>
    );
  }

  const inputPlaceholder = atMax
    ? t("fields.authorsAtMax")
    : value.length > 0
      ? ""
      : t("fields.authorPlaceholder");

  return (
    <CommandPrimitive
      label={t("fields.author")}
      onKeyDown={pressButtonOnEnter}
      shouldFilter={false}
    >
      <Popover onOpenChange={changeOpen} open={open && !atMax && !isReadOnly}>
        <PopoverAnchor asChild>
          <div
            className={cn(
              "flex min-h-12 cursor-text flex-wrap items-center gap-2 rounded-lg border border-input bg-field px-2.5 py-2 transition-[border-color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 md:min-h-10 md:py-1.25",
              invalid &&
                "border-destructive focus-within:border-destructive focus-within:ring-destructive/20",
            )}
            data-slot="authors-field"
            ref={anchorRef}
          >
            {value.map((author, index) => (
              <span
                className="inline-flex min-h-7 max-w-full items-center gap-1.5 rounded-full border border-accent-border bg-accent py-0 pr-1.5 pl-3 text-sm font-medium text-accent-foreground data-[read-only=true]:pr-3"
                data-read-only={isReadOnly}
                key={author.kind === "catalog" ? author.id : `custom:${author.name}`}
              >
                <span className="min-w-0 wrap-anywhere">{author.name}</span>
                {isReadOnly ? null : (
                  <button
                    aria-label={t("fields.authorsRemove", { name: author.name })}
                    className="relative grid size-[18px] shrink-0 cursor-pointer place-items-center rounded-full text-accent-foreground opacity-65 transition-[opacity,background-color] after:absolute after:-inset-[3px] hover:bg-accent-foreground/15 hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:outline-none max-md:size-11"
                    onClick={() => {
                      removeAt(index);
                      inputRef.current?.focus();
                    }}
                    type="button"
                  >
                    <UiIcon className="size-3" name="x" size={12} />
                  </button>
                )}
              </span>
            ))}
            <CommandPrimitive.Input
              aria-describedby={describedBy}
              aria-invalid={invalid}
              aria-required
              className="h-7 min-w-[90px] flex-1 border-0 bg-transparent text-base text-ink outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
              disabled={atMax && !isReadOnly}
              onClick={() => setOpen(true)}
              onFocus={() => setOpen(true)}
              onKeyDown={handleKeyDown}
              onValueChange={(next) => {
                setDraft(next);
                setIsDraftPicked(false);
                setOpen(true);
              }}
              placeholder={isReadOnly ? "" : inputPlaceholder}
              readOnly={isReadOnly}
              ref={inputRef}
              value={isReadOnly ? "" : draft}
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
            {recentOptions.length > 0 ? (
              <CommandGroup heading={t("author.recentHeading")} variant="sectioned">
                {recentOptions.map((author) => authorItem({ author, isLocked: false }))}
              </CommandGroup>
            ) : null}
            {allOptions.length > 0 ? (
              <CommandGroup heading={t("author.allHeading")} variant="sectioned">
                {allOptions.map((author) => authorItem({ author, isLocked: lookup.isStale }))}
              </CommandGroup>
            ) : null}
            {draftIsNewAuthor ? (
              <CommandGroup heading={t("author.createHeading")} variant="sectioned">
                <CommandItem
                  className="cursor-pointer"
                  onSelect={addCustom}
                  value={`create-${query}`}
                >
                  <UiIcon className="text-primary" name="plus" size={16} />
                  <span className="min-w-0 truncate">
                    {t("author.create", { name: trimmedDraft })}
                  </span>
                </CommandItem>
              </CommandGroup>
            ) : null}
            {lookup.hasFailed ? <PickerRetryItem onRetry={lookup.retry} /> : null}
          </CommandList>
          <LookupStatus
            emptyText={draftIsNewAuthor ? null : t("author.empty")}
            hasOptions={hasOptions}
            loadingText={t("author.searching")}
            lookup={lookup}
          />
        </PopoverContent>
      </Popover>
    </CommandPrimitive>
  );
}

export function useAuthorsFieldFocus() {
  const inputRef = useRef<Nullable<HTMLInputElement>>(null);
  return {
    fieldProps: { inputRef },
    labelProps: {
      className: "cursor-pointer",
      onClick: () => inputRef.current?.focus(),
    },
  };
}
