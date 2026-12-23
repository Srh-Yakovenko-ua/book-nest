"use client";

import type { BookView, Nullable } from "@app/shared";

import { collapseSpaces } from "@app/shared";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import type { PickerStatusMessage } from "@/components/picker-status";
import type { FeedbackSession } from "@/lib/recovery-feedback";

import { UiIcon } from "@/components/icons";
import { PickerRetryItem, PickerStatus } from "@/components/picker-status";
import { Button } from "@/components/ui/button";
import { Command, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useBook } from "@/features/books/api/use-book";
import { AddCharacterDialog } from "@/features/characters/components/add-character-dialog";
import { toCharacterBookContext } from "@/features/characters/model/characters-roster-query";
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll";
import { assertNever } from "@/lib/assert-never";
import { captureFeedbackSession } from "@/lib/recovery-feedback";

import type {
  NoteCharacterRoster,
  NoteCharacterRosterState,
} from "../api/use-note-character-roster";
import type { ConfirmedNoteCharacter } from "../hooks/use-note-book-context";
import type { NoteCharacterOption } from "../model/note-characters";

import { useNoteCharacterRoster } from "../api/use-note-character-roster";
import { NoteCharacterAvatar } from "./note-character-chips";
import { NOTE_FORM_FIELD_IDS } from "./note-form-field-ids";

const NOTE_CHARACTER_PICKER = {
  createValue: "create-character",
  searchMaxLength: 100,
} as const;

type CharacterCreation = { name: string; session: FeedbackSession };

type NoteCharacterSelection = {
  isFull: boolean;
  selectedIds: ReadonlySet<string>;
  toggle: (option: NoteCharacterOption) => void;
};

export function NoteCharacterPicker({
  bookId,
  disabled,
  isInvalid,
  onCharacterConfirmed,
  selection,
  triggerRef,
}: {
  bookId: Nullable<string>;
  disabled: boolean;
  isInvalid: boolean;
  onCharacterConfirmed: (character: ConfirmedNoteCharacter) => void;
  selection: NoteCharacterSelection;
  triggerRef: (element: Nullable<HTMLButtonElement>) => void;
}) {
  const t = useTranslations("notes.form.characters");
  const [isOpen, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [creation, setCreation] = useState<Nullable<CharacterCreation>>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const roster = useNoteCharacterRoster({ bookId, enabled: isOpen, search: query });
  const { data: book } = useBook(bookId ?? "", { enabled: isOpen && bookId !== null });
  const newName = collapseSpaces(query);
  const canCreate = book !== undefined && roster.isAbsenceConfirmed && !selection.isFull;
  const createLabel = newName === "" ? t("createBlank") : t("create", { name: newName });

  function changeOpen(open: boolean) {
    setOpen(open);
    if (!open) setQuery("");
  }

  return (
    <Popover onOpenChange={changeOpen} open={isOpen}>
      <PopoverTrigger asChild>
        <Button
          aria-describedby={NOTE_FORM_FIELD_IDS.charactersHelp}
          aria-invalid={isInvalid}
          className="max-sm:min-h-11"
          disabled={disabled || bookId === null}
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
            maxLength={NOTE_CHARACTER_PICKER.searchMaxLength}
            onValueChange={setQuery}
            placeholder={t("search")}
            ref={searchRef}
            value={query}
          />
          <PickerStatus
            loadMoreErrorText={t("loadMoreError")}
            message={toStatusMessage({ isBrowsing: query.trim() === "", state: roster.state, t })}
            pagination={roster}
          />
          <CharacterResults
            createLabel={canCreate ? createLabel : null}
            key={`${bookId ?? ""}:${query.trim()}`}
            onCreate={() => setCreation({ name: newName, session: captureFeedbackSession() })}
            roster={roster}
            selection={selection}
          />
        </Command>
        {book === undefined ? null : (
          <NoteCharacterCreateDialog
            book={book}
            creation={creation}
            onClose={() => setCreation(null)}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              const search = searchRef.current;
              const target = search?.isConnected
                ? search
                : document.getElementById(NOTE_FORM_FIELD_IDS.characters);
              target?.focus();
            }}
            onConfirmed={(character) => {
              changeOpen(false);
              onCharacterConfirmed(character);
            }}
          />
        )}
      </PopoverContent>
    </Popover>
  );
}

function CharacterResults({
  createLabel,
  onCreate,
  roster,
  selection,
}: {
  createLabel: Nullable<string>;
  onCreate: () => void;
  roster: NoteCharacterRoster;
  selection: NoteCharacterSelection;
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
                <span className="flex min-w-0 flex-1 flex-col wrap-anywhere">
                  <span>{option.name}</span>
                  {option.distinction === undefined ? null : (
                    <span className="text-xs text-muted-foreground">{option.distinction}</span>
                  )}
                </span>
              </CommandItem>
            );
          })
        : null}
      {createLabel === null ? null : (
        <CommandItem
          className="min-h-11 cursor-pointer sm:min-h-0"
          onSelect={onCreate}
          value={NOTE_CHARACTER_PICKER.createValue}
        >
          <UiIcon name="plus" size={14} />
          <span className="min-w-0 flex-1 wrap-anywhere">{createLabel}</span>
        </CommandItem>
      )}
      {state.kind === "error" || roster.isLoadMoreError ? (
        <PickerRetryItem onRetry={roster.retry} />
      ) : null}
    </CommandList>
  );
}

function NoteCharacterCreateDialog({
  book,
  creation,
  onClose,
  onCloseAutoFocus,
  onConfirmed,
}: {
  book: BookView;
  creation: Nullable<CharacterCreation>;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
  onConfirmed: (character: ConfirmedNoteCharacter) => void;
}) {
  const t = useTranslations("notes.form.characters");

  return (
    <AddCharacterDialog
      book={book}
      bookContext={toCharacterBookContext(book)}
      inlineSelection={{
        initialName: creation?.name ?? "",
        notice: t("createNotice"),
        onConfirmed: (character) => {
          if (creation === null) return;
          onConfirmed({ ...character, bookId: book.id, session: creation.session });
        },
      }}
      onCloseAutoFocus={onCloseAutoFocus}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      open={creation !== null}
    />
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
