"use client";

import type { Nullable, TagColor } from "@app/shared";
import type { Control, FieldErrors } from "react-hook-form";

import { BOOK_TAGS_MAX, TAG_ERROR_CODES } from "@app/shared";
import { Command as CommandPrimitive, useCommandState } from "cmdk";
import { useTranslations } from "next-intl";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { useController } from "react-hook-form";

import { UiIcon } from "@/components/icons";
import { PickerRetryItem } from "@/components/picker-status";
import { TagChip } from "@/components/tag-chip";
import { CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import { PALETTE_COLOR_STYLES } from "@/components/ui/palette-color";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { TagInput } from "@/components/ui/tag-input";
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll";
import { hasHighlightedOption, pressButtonOnEnter } from "@/lib/command-keys";

import type { CreateBookFormValues } from "../model/create-book-form";

import { firstErrorMessage } from "../model/book-form-error-fields";
import { useBookTagOptions } from "../model/use-book-tag-options";
import { BookTagsHint } from "./book-tags-hint";
import { LookupStatus } from "./lookup-status";

const TAGS_LIMIT_ERROR_TYPES: ReadonlySet<string> = new Set([
  TAG_ERROR_CODES.bookTagLimitExceeded,
  "too_big",
]);

const TAGS_FIELD_IDS = {
  error: "book-tags-error",
  hint: "book-tags-hint",
  input: "book-tags",
} as const;

type TagsFieldProps = {
  control: Control<CreateBookFormValues>;
  errors: FieldErrors<CreateBookFormValues>;
  onUncommittedChange?: (isUncommitted: boolean) => void;
  tagColorOf: (name: string) => TagColor;
};

export function TagsField(props: TagsFieldProps) {
  return (
    <CommandPrimitive
      className="flex flex-col gap-2"
      onKeyDown={pressButtonOnEnter}
      shouldFilter={false}
    >
      <TagsCombobox {...props} />
    </CommandPrimitive>
  );
}

function TagsCombobox({ control, errors, onUncommittedChange, tagColorOf }: TagsFieldProps) {
  const t = useTranslations("books");
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
  const optionsRef = useRef<HTMLDivElement>(null);
  const { field } = useController({ control, name: "tags" });
  const value = field.value ?? [];
  const [draft, setDraft] = useState("");
  const [pickedTerm, setPickedTerm] = useState("");
  const [draftError, setDraftError] = useState<Nullable<string>>(null);
  const [open, setOpen] = useState(false);
  const [isBrowsing, setIsBrowsing] = useState(false);
  const activeOptionId = useCommandState((state) => state.selectedItemId);
  const hasActiveValue = useCommandState((state) => Boolean(state.value));
  const options = useBookTagOptions({ draft, selected: value });
  const { canCreate, committableName, isAtMax, lookup, suggestions, term } = options;
  const { onScroll, scrollRef } = useInfiniteScroll({
    hasNextPage: lookup.hasNextPage,
    isFetchingNextPage: lookup.isFetchingNextPage,
    itemCount: suggestions.length,
    onLoadMore: lookup.fetchNextPage,
  });

  const isOpen = open && !isAtMax;
  const isOptionActive = isOpen && isBrowsing && hasActiveValue;
  const isUncommitted = term !== "" && term !== pickedTerm;
  const errorText = draftError ?? tagsErrorText();

  const reportUncommitted = useEffectEvent((next: boolean) => onUncommittedChange?.(next));

  useEffect(() => {
    reportUncommitted(isUncommitted);
  }, [isUncommitted]);

  const blockSubmitWithDraft = useEffectEvent((event: SubmitEvent) => {
    if (!isUncommitted) return;
    event.preventDefault();
    event.stopPropagation();
    setDraftError(t("classification.tagsUncommitted"));
    inputRef.current?.focus();
  });

  useEffect(() => {
    const form = inputRef.current?.form;
    if (form === null || form === undefined) return;
    const handleSubmit = (event: SubmitEvent) => blockSubmitWithDraft(event);
    form.addEventListener("submit", handleSubmit, { capture: true });
    return () => form.removeEventListener("submit", handleSubmit, { capture: true });
  }, []);

  function tagsErrorText(): Nullable<string> {
    const type = errors.tags?.type;
    if (typeof type === "string" && TAGS_LIMIT_ERROR_TYPES.has(type)) {
      return t("classification.tagsLimitReached", { max: BOOK_TAGS_MAX });
    }
    return firstErrorMessage(errors.tags) ?? null;
  }

  function emptyText(): Nullable<string> {
    if (canCreate) return null;
    if (lookup.status === "results") return t("classification.tagsAllPicked");
    return term === "" ? t("classification.tagsNoSaved") : t("classification.tagsEmpty");
  }

  function changeDraft(next: string) {
    setDraft(next);
    setIsBrowsing(false);
    setPickedTerm("");
    setDraftError(null);
    setOpen(true);
  }

  function addTag(name: string) {
    if (isAtMax) return;
    const next = [...value, name];
    field.onChange(next);
    setDraftError(null);
    setPickedTerm(term);
    if (next.length >= BOOK_TAGS_MAX) setDraft("");
    else inputRef.current?.select();
  }

  function commitDraft() {
    if (term === "") return;
    if (options.isSelected) {
      setDraft("");
      return;
    }
    if (options.invalidReason !== undefined) {
      setDraftError(options.invalidReason);
      return;
    }
    if (committableName === undefined || isAtMax) return;
    addTag(committableName);
    setDraft("");
  }

  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next && !isUncommitted) setDraft("");
  }

  return (
    <>
      <Popover onOpenChange={changeOpen} open={isOpen}>
        <PopoverAnchor asChild>
          <div ref={anchorRef}>
            <TagInput
              aria-activedescendant={isOptionActive ? activeOptionId : undefined}
              aria-autocomplete="list"
              aria-controls={isOpen ? listId : undefined}
              aria-describedby={
                errorText === null
                  ? TAGS_FIELD_IDS.hint
                  : `${TAGS_FIELD_IDS.error} ${TAGS_FIELD_IDS.hint}`
              }
              aria-expanded={isOpen}
              aria-invalid={errorText !== null}
              atMax={isAtMax}
              chipStyle={(tag) => {
                const colors = PALETTE_COLOR_STYLES[tagColorOf(tag)];
                return { backgroundColor: colors.bg, color: colors.text };
              }}
              draft={draft}
              hasActiveOption={() => isOptionActive && hasHighlightedOption(optionsRef.current)}
              id={TAGS_FIELD_IDS.input}
              inputClassName={isAtMax ? "basis-full" : undefined}
              onCommitDraft={commitDraft}
              onDraftChange={changeDraft}
              onFocus={() => setOpen(true)}
              onKeyDownCapture={(event) => {
                if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
                setOpen(true);
                setIsBrowsing(true);
              }}
              onValueChange={field.onChange}
              placeholder={
                isAtMax ? t("classification.tagsAtMax") : t("classification.tagsPlaceholder")
              }
              ref={inputRef}
              removeLabel={(name) => t("classification.tagsRemove", { name })}
              role="combobox"
              value={value}
            />
          </div>
        </PopoverAnchor>
        <PopoverContent
          align="start"
          className="w-(--radix-popover-trigger-width) max-w-(--radix-popover-content-available-width) gap-0 p-0"
          onInteractOutside={(event) => {
            const target = event.detail.originalEvent.target;
            if (target instanceof Node && anchorRef.current?.contains(target)) {
              event.preventDefault();
            }
          }}
          onOpenAutoFocus={(event) => event.preventDefault()}
          sideOffset={6}
        >
          <div id={listId} ref={optionsRef}>
            <CommandList onScroll={onScroll} ref={scrollRef}>
              {suggestions.length > 0 ? (
                <CommandGroup heading={t("classification.tagsSuggestions")} variant="sectioned">
                  {suggestions.map((tag) => (
                    <CommandItem
                      className="cursor-pointer max-md:min-h-11 [&>svg:last-child]:hidden"
                      disabled={lookup.isStale}
                      key={tag.id}
                      onSelect={() => addTag(tag.name)}
                      value={tag.id}
                    >
                      <TagChip className="py-0.5 text-xs" color={tag.color} name={tag.name} />
                    </CommandItem>
                  ))}
                </CommandGroup>
              ) : null}
              {canCreate ? (
                <CommandGroup heading={t("classification.tagsCreateHeading")} variant="sectioned">
                  <CommandItem
                    className="cursor-pointer max-md:min-h-11"
                    onSelect={commitDraft}
                    value="__create__"
                  >
                    <UiIcon className="text-primary" name="plus" size={16} />
                    <span className="flex min-w-0 flex-col">
                      <span className="wrap-anywhere">
                        {t("classification.tagsCreate", { name: term })}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {t("classification.tagsCreateHint")}
                      </span>
                    </span>
                  </CommandItem>
                </CommandGroup>
              ) : null}
              {lookup.hasFailed ? <PickerRetryItem onRetry={lookup.retry} /> : null}
            </CommandList>
          </div>
          <LookupStatus
            emptyText={emptyText()}
            hasOptions={suggestions.length > 0}
            loadingText={t("classification.tagsSearching")}
            lookup={lookup}
          />
        </PopoverContent>
      </Popover>
      <BookTagsHint count={value.length} id={TAGS_FIELD_IDS.hint} />
      {errorText === null ? null : (
        <p className="text-xs text-destructive" id={TAGS_FIELD_IDS.error} role="alert">
          {errorText}
        </p>
      )}
    </>
  );
}
