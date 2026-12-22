"use client";

import type { Nullable } from "@app/shared";

import { BOOK_TAGS_MAX, TAG_ERROR_CODES } from "@app/shared";
import { Command as CommandPrimitive } from "cmdk";
import { useTranslations } from "next-intl";
import { type KeyboardEvent, useRef, useState } from "react";

import { DiscardChangesDialog } from "@/components/discard-changes-dialog";
import { UiIcon } from "@/components/icons";
import { PickerRetryItem } from "@/components/picker-status";
import { Button } from "@/components/ui/button";
import { CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { useCloseGuard } from "@/hooks/use-close-guard";
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll";
import { hasHighlightedOption, pressButtonOnEnter } from "@/lib/command-keys";
import { focusDialogContent } from "@/lib/dialog-initial-focus";
import { ApiError } from "@/lib/http-client";

import { useBookTagOptions } from "../model/use-book-tag-options";
import { BookTagsHint } from "./book-tags-hint";
import { LookupStatus } from "./lookup-status";

const TAGS_DIALOG_IDS = {
  error: "bulk-tags-error",
  hint: "bulk-tags-hint",
} as const;

type BookTagsDialogProps = {
  bookCount: number;
  onConfirm: (tags: string[]) => Promise<void>;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function BookTagsDialog({ bookCount, onConfirm, onOpenChange, open }: BookTagsDialogProps) {
  const t = useTranslations("books.library.tagsDialog");
  const tCommon = useTranslations("common");
  const tClass = useTranslations("books.classification");
  const [tags, setTags] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pickedTerm, setPickedTerm] = useState("");
  const [error, setError] = useState<Nullable<string>>(null);
  const [isBrowsing, setIsBrowsing] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
  const optionsRef = useRef<HTMLDivElement>(null);
  const options = useBookTagOptions({ draft, selected: tags });
  const { canCreate, committableName, invalidReason, isAtMax, lookup, suggestions, term } = options;
  const { onScroll, scrollRef } = useInfiniteScroll({
    hasNextPage: lookup.hasNextPage,
    isFetchingNextPage: lookup.isFetchingNextPage,
    itemCount: suggestions.length,
    onLoadMore: lookup.fetchNextPage,
  });
  const isUncommitted = term !== "" && term !== pickedTerm;
  const canConfirm = (tags.length > 0 || isUncommitted) && !isSubmitting;
  const guard = useCloseGuard({
    focusFallback: () => contentRef.current?.focus(),
    isDirty: tags.length > 0 || isUncommitted,
    isOpen: open,
    isPending: isSubmitting,
    onClose: () => {
      reset();
      onOpenChange(false);
    },
  });

  function addTag(name: string) {
    if (isAtMax) return;
    const next = [...tags, name];
    setTags(next);
    setError(null);
    setPickedTerm(term);
    if (next.length >= BOOK_TAGS_MAX) setDraft("");
    else inputRef.current?.select();
  }

  function commitDraft() {
    if (options.isSelected) {
      setDraft("");
      return;
    }
    if (committableName === undefined || isAtMax) return;
    addTag(committableName);
    setDraft("");
  }

  function removeTag(target: string) {
    setTags(tags.filter((tag) => tag !== target));
    setError(null);
    inputRef.current?.focus();
  }

  function changePopoverOpen(next: boolean) {
    setPopoverOpen(next);
    if (!next) setIsBrowsing(false);
    if (!next && !isUncommitted) setDraft("");
  }

  function emptyText(): Nullable<string> {
    if (canCreate) return null;
    if (invalidReason !== undefined) return invalidReason;
    if (lookup.status === "results") return tClass("tagsAllPicked");
    return term === "" ? tClass("tagsNoSaved") : tClass("tagsEmpty");
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      setPopoverOpen(true);
      setIsBrowsing(true);
      return;
    }
    const isPicking = isBrowsing && hasHighlightedOption(optionsRef.current);
    if (event.key === "," || (event.key === "Enter" && !isPicking)) {
      event.preventDefault();
      commitDraft();
      return;
    }
    if (event.key === "Backspace" && draft === "" && tags.length > 0) {
      const last = tags.at(-1);
      if (last !== undefined) removeTag(last);
    }
  }

  function reset() {
    setTags([]);
    setDraft("");
    setPickedTerm("");
    setError(null);
  }

  async function handleConfirm() {
    if (isUncommitted) {
      setError(tClass("tagsUncommitted"));
      inputRef.current?.focus();
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      await onConfirm(tags);
      guard.close();
    } catch (failure) {
      if (isTagLimitError(failure)) setError(tClass("tagsLimitReached", { max: BOOK_TAGS_MAX }));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog
      onOpenChange={(next) => {
        if (!next) guard.requestClose();
      }}
      open={open}
    >
      <DialogContent
        aria-busy={isSubmitting}
        className="sm:max-w-md"
        closeLabel={tCommon("close")}
        onOpenAutoFocus={focusDialogContent}
        ref={contentRef}
      >
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>
            {t("description", { count: bookCount })} {t("limitNote", { max: BOOK_TAGS_MAX })}
          </DialogDescription>
        </DialogHeader>

        <CommandPrimitive
          className="flex flex-col gap-2"
          label={tClass("tags")}
          onKeyDown={pressButtonOnEnter}
          shouldFilter={false}
        >
          <span aria-hidden className="text-sm leading-none font-medium text-foreground">
            {tClass("tags")}
          </span>
          <Popover onOpenChange={changePopoverOpen} open={popoverOpen && !isAtMax}>
            <PopoverAnchor asChild>
              <div
                className="flex min-h-12 flex-wrap items-center gap-2 rounded-md border border-input bg-field px-2.5 py-2 transition-[border-color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50"
                ref={anchorRef}
              >
                {tags.map((tag) => (
                  <span
                    className="inline-flex min-h-7 max-w-full items-center gap-1.5 rounded-full border border-accent-border bg-accent py-0 pr-1.5 pl-3 text-xs font-medium text-accent-foreground"
                    key={tag}
                  >
                    <span className="min-w-0 wrap-anywhere">{tag}</span>
                    <button
                      aria-label={t("removeTag", { name: tag })}
                      className="relative grid size-4.5 shrink-0 cursor-pointer place-items-center rounded-full text-accent-foreground opacity-65 transition-[opacity,background-color] after:absolute after:-inset-[3px] hover:bg-accent-foreground/15 hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:outline-none max-md:size-11"
                      disabled={isSubmitting}
                      onClick={() => removeTag(tag)}
                      type="button"
                    >
                      <UiIcon className="size-3" name="x" size={12} />
                    </button>
                  </span>
                ))}
                <CommandPrimitive.Input
                  aria-describedby={
                    error === null
                      ? TAGS_DIALOG_IDS.hint
                      : `${TAGS_DIALOG_IDS.error} ${TAGS_DIALOG_IDS.hint}`
                  }
                  aria-invalid={error !== null}
                  className="h-7 min-w-[90px] flex-1 border-0 bg-transparent text-sm text-ink outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed max-md:h-11 max-md:text-base"
                  disabled={isSubmitting}
                  onFocus={() => setPopoverOpen(true)}
                  onKeyDown={handleKeyDown}
                  onValueChange={(next) => {
                    setDraft(next);
                    setIsBrowsing(false);
                    setPickedTerm("");
                    setError(null);
                    setPopoverOpen(true);
                  }}
                  placeholder={isAtMax ? tClass("tagsAtMax") : tClass("tagsPlaceholder")}
                  readOnly={isAtMax}
                  ref={inputRef}
                  value={draft}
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
              ref={optionsRef}
              sideOffset={6}
            >
              <CommandList onScroll={onScroll} ref={scrollRef}>
                {suggestions.length > 0 ? (
                  <CommandGroup heading={tClass("tagsSuggestions")} variant="sectioned">
                    {suggestions.map((tag) => (
                      <CommandItem
                        className="cursor-pointer max-md:min-h-11"
                        disabled={lookup.isStale}
                        key={tag.id}
                        onSelect={() => addTag(tag.name)}
                        value={tag.id}
                      >
                        <UiIcon className="text-muted-foreground" name="tag" size={16} />
                        <span className="min-w-0 wrap-anywhere">{tag.name}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                ) : null}
                {canCreate ? (
                  <CommandGroup heading={tClass("tagsCreateHeading")} variant="sectioned">
                    <CommandItem
                      className="cursor-pointer max-md:min-h-11"
                      onSelect={commitDraft}
                      value={`create-${term}`}
                    >
                      <UiIcon className="text-primary" name="plus" size={16} />
                      <span className="min-w-0 wrap-anywhere">
                        {tClass("tagsCreate", { name: term })}
                      </span>
                    </CommandItem>
                  </CommandGroup>
                ) : null}
                {lookup.hasFailed ? <PickerRetryItem onRetry={lookup.retry} /> : null}
              </CommandList>
              <LookupStatus
                emptyText={emptyText()}
                hasOptions={suggestions.length > 0}
                loadingText={tClass("tagsSearching")}
                lookup={lookup}
              />
            </PopoverContent>
          </Popover>
          <BookTagsHint count={tags.length} id={TAGS_DIALOG_IDS.hint} />
          {error === null ? null : (
            <p className="text-xs text-destructive" id={TAGS_DIALOG_IDS.error} role="alert">
              {error}
            </p>
          )}
        </CommandPrimitive>

        <DialogFooter>
          <Button disabled={isSubmitting} onClick={guard.requestClose} variant="secondary">
            {t("cancel")}
          </Button>
          <Button
            disabled={!canConfirm}
            loading={isSubmitting}
            onClick={() => void handleConfirm()}
          >
            {t("confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>

      <DiscardChangesDialog {...guard.discardDialog} />
    </Dialog>
  );
}

function isTagLimitError(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  return (
    error.fieldErrors?.some(({ code }) => code === TAG_ERROR_CODES.bookTagLimitExceeded) ?? false
  );
}
