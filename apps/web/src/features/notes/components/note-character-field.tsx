"use client";

import type { Nullable } from "@app/shared";

import { NOTE_INPUT_LIMITS } from "@app/shared";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Controller } from "react-hook-form";

import type { PickerStatusMessage } from "@/components/picker-status";

import { UiIcon } from "@/components/icons";
import { PickerRetryItem, PickerStatus } from "@/components/picker-status";
import { Button } from "@/components/ui/button";
import { Command, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll";
import { assertNever } from "@/lib/assert-never";

import type {
  NoteCharacterRoster,
  NoteCharacterRosterState,
} from "../api/use-note-character-roster";
import type { NoteCharacterOption } from "../model/note-characters";
import type { NoteFormControl } from "../model/note-form-schema";

import { useNoteCharacterRoster } from "../api/use-note-character-roster";
import { NoteCharacterAvatar } from "./note-character-chips";
import { NOTE_FORM_FIELD_IDS } from "./note-form-field-ids";

const NOTE_CHARACTER_FIELD = {
  searchMaxLength: 100,
} as const;

type CharacterSelection = {
  isFull: boolean;
  selectedIds: ReadonlySet<string>;
  toggle: (option: NoteCharacterOption) => void;
};

export function NoteCharacterField({
  bookId,
  control,
  fixedCharacterId,
}: {
  bookId: Nullable<string>;
  control: NoteFormControl;
  fixedCharacterId: Nullable<string>;
}) {
  const t = useTranslations("notes.form.characters");
  const tForm = useTranslations("notes.form");

  return (
    <div
      aria-describedby={NOTE_FORM_FIELD_IDS.charactersHelp}
      aria-labelledby={NOTE_FORM_FIELD_IDS.charactersLabel}
      className="flex flex-col gap-2"
      role="group"
    >
      <Label className="flex-wrap" id={NOTE_FORM_FIELD_IDS.charactersLabel}>
        {t("label")}
        {fixedCharacterId === null ? (
          <>
            {" "}
            <span className="text-xs font-normal text-muted-foreground">{tForm("optional")}</span>
          </>
        ) : null}
      </Label>
      <Controller
        control={control}
        name="characters"
        render={({ field }) => {
          const selected = field.value;
          const selectedIds = new Set(selected.map(({ id }) => id));
          const isFull = selected.length >= NOTE_INPUT_LIMITS.charactersMax;
          const remove = (id: string) =>
            field.onChange(selected.filter((option) => option.id !== id));
          const toggle = (option: NoteCharacterOption) => {
            if (selectedIds.has(option.id)) {
              if (option.id !== fixedCharacterId) remove(option.id);
              return;
            }
            if (!isFull) field.onChange([...selected, option]);
          };

          return (
            <>
              <div className="flex min-w-0 flex-wrap items-center gap-1.5 rounded-lg border border-input bg-field p-1.5">
                {selected.length === 0 ? null : (
                  <ul aria-label={t("selected")} className="flex min-w-0 flex-wrap gap-1.5">
                    {selected.map((option) => (
                      <li
                        className="inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-full border border-border bg-secondary/40 py-0.5 pl-0.5 text-sm"
                        key={option.id}
                      >
                        <NoteCharacterAvatar option={option} />
                        <span className="min-w-0 wrap-anywhere">{option.name}</span>
                        {option.id === fixedCharacterId ? (
                          <FixedCharacterMark />
                        ) : (
                          <Button
                            aria-label={t("remove", { name: option.name })}
                            className="rounded-full"
                            onClick={(event) => {
                              const focusTarget = focusTargetAfterChipRemoval(event.currentTarget);
                              remove(option.id);
                              focusTarget?.focus();
                            }}
                            size="icon-xs"
                            type="button"
                            variant="ghost"
                          >
                            <UiIcon name="x" size={12} />
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                <CharacterPicker
                  bookId={bookId}
                  selection={{ isFull, selectedIds, toggle }}
                  triggerRef={field.ref}
                />
              </div>
              {isFull ? (
                <p className="text-xs text-muted-foreground" role="status">
                  {t("limitReached", { max: NOTE_INPUT_LIMITS.charactersMax })}
                </p>
              ) : null}
            </>
          );
        }}
      />
      <p className="text-xs text-muted-foreground" id={NOTE_FORM_FIELD_IDS.charactersHelp}>
        {bookId === null ? t("pickBookFirst") : t("help")}
      </p>
    </div>
  );
}

function CharacterPicker({
  bookId,
  selection,
  triggerRef,
}: {
  bookId: Nullable<string>;
  selection: CharacterSelection;
  triggerRef: (element: Nullable<HTMLButtonElement>) => void;
}) {
  const t = useTranslations("notes.form.characters");
  const [isOpen, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const roster = useNoteCharacterRoster({ bookId, enabled: isOpen, search: query });

  return (
    <Popover
      onOpenChange={(open) => {
        setOpen(open);
        if (!open) setQuery("");
      }}
      open={isOpen}
    >
      <PopoverTrigger asChild>
        <Button
          aria-describedby={NOTE_FORM_FIELD_IDS.charactersHelp}
          disabled={bookId === null}
          id={NOTE_FORM_FIELD_IDS.characters}
          ref={triggerRef}
          size="sm"
          type="button"
          variant="outline"
        >
          <UiIcon name="plus" size={14} />
          {t("add")}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="max-h-(--radix-popover-content-available-height) w-72 max-w-(--radix-popover-content-available-width) p-0"
      >
        <Command label={t("search")} shouldFilter={false}>
          <CommandInput
            maxLength={NOTE_CHARACTER_FIELD.searchMaxLength}
            onValueChange={setQuery}
            placeholder={t("search")}
            value={query}
          />
          <PickerStatus
            loadMoreErrorText={t("loadMoreError")}
            message={toStatusMessage({ isBrowsing: query.trim() === "", state: roster.state, t })}
            pagination={roster}
          />
          <CharacterResults
            key={`${bookId ?? ""}:${query.trim()}`}
            roster={roster}
            selection={selection}
          />
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function CharacterResults({
  roster,
  selection,
}: {
  roster: NoteCharacterRoster;
  selection: CharacterSelection;
}) {
  const t = useTranslations("notes.form.characters");
  const { state } = roster;
  const { onScroll, scrollRef } = useInfiniteScroll({
    hasNextPage: roster.hasNextPage,
    isFetchingNextPage: roster.isFetchingNextPage,
    itemCount: state.kind === "results" ? state.options.length : 0,
    onLoadMore: roster.fetchNextPage,
  });

  return (
    <CommandList
      aria-busy={state.kind === "loading" || roster.isFetchingNextPage}
      label={t("results")}
      onScroll={onScroll}
      ref={scrollRef}
    >
      {state.kind === "results"
        ? state.options.map((option) => {
            const isSelected = selection.selectedIds.has(option.id);
            return (
              <CommandItem
                aria-checked={isSelected}
                className="min-h-11 cursor-pointer sm:min-h-0"
                data-checked={isSelected}
                disabled={state.isStale || (selection.isFull && !isSelected)}
                key={`${option.id}:${state.isStale ? "stale" : "fresh"}`}
                onSelect={() => selection.toggle(option)}
                value={option.id}
              >
                <NoteCharacterAvatar option={option} />
                <span className="min-w-0 flex-1 wrap-anywhere">{option.name}</span>
              </CommandItem>
            );
          })
        : null}
      {state.kind === "error" || roster.isLoadMoreError ? (
        <PickerRetryItem onRetry={roster.retry} />
      ) : null}
    </CommandList>
  );
}

function FixedCharacterMark() {
  const t = useTranslations("notes.form.characters");

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex size-6 shrink-0 items-center justify-center text-muted-foreground">
          <UiIcon name="lock" size={12} />
          <span className="sr-only">{t("fixed")}</span>
        </span>
      </TooltipTrigger>
      <TooltipContent>{t("fixed")}</TooltipContent>
    </Tooltip>
  );
}

function focusTargetAfterChipRemoval(removeButton: HTMLButtonElement): Nullable<HTMLElement> {
  const chipList = removeButton.closest("ul");
  const removeButtons =
    chipList === null ? [] : [...chipList.querySelectorAll<HTMLButtonElement>("li > button")];
  const removedIndex = removeButtons.indexOf(removeButton);
  return (
    removeButtons[removedIndex + 1] ??
    removeButtons[removedIndex - 1] ??
    document.getElementById(NOTE_FORM_FIELD_IDS.characters)
  );
}

function toStatusMessage({
  isBrowsing,
  state,
  t,
}: {
  isBrowsing: boolean;
  state: NoteCharacterRosterState;
  t: ReturnType<typeof useTranslations<"notes.form.characters">>;
}): Nullable<PickerStatusMessage> {
  switch (state.kind) {
    case "empty":
      return { text: t(isBrowsing ? "emptyBook" : "empty"), tone: "info" };
    case "error":
      return { text: t("error"), tone: "error" };
    case "hint":
      return { text: t("hint"), tone: "info" };
    case "idle":
    case "results":
      return null;
    case "loading":
      return { text: t("loading"), tone: "progress" };
    default:
      return assertNever(state);
  }
}
