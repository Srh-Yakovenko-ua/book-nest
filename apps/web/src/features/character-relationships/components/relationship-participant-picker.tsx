"use client";

import type { Nullable } from "@app/shared";
import type { LucideIcon } from "lucide-react";
import type { ComponentType, Ref } from "react";

import { ChevronsUpDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";

import type { PickerStatusMessage } from "@/components/picker-status";

import { UiIcon } from "@/components/icons";
import { PickerRetryItem, PickerStatus } from "@/components/picker-status";
import { Button } from "@/components/ui/button";
import { Command, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { FIELD_TRIGGER_BORDER } from "@/components/ui/field-trigger-border";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll";
import { assertNever } from "@/lib/assert-never";
import { cn } from "@/lib/utils";

import type {
  RelationshipRosterSearch,
  RelationshipRosterSearchState,
} from "../api/use-relationship-roster-search";
import type { RelationshipParticipant } from "../model/relationship-form-schema";
import type { RelationshipParticipantLineFit } from "./relationship-participant-chip";

import { useRelationshipRosterSearch } from "../api/use-relationship-roster-search";
import {
  hasClampedParticipantName,
  RelationshipParticipantChip,
} from "./relationship-participant-chip";

const PARTICIPANT_PICKER = {
  searchMaxLength: 100,
  triggerFit: {
    truncate: "h-11 sm:h-10",
    wrap: "h-auto min-h-11 py-2 whitespace-normal sm:min-h-10",
  },
} as const;

export type RelationshipPickerValueViewProps = {
  lineFit?: RelationshipParticipantLineFit;
  participant: RelationshipParticipant;
  textRef: Ref<HTMLSpanElement>;
};

type ParticipantClear = {
  hint?: string;
  label: string;
  onClear: () => void;
};

type ParticipantPick = (participant: RelationshipParticipant) => void;

type RelationshipParticipantPickerProps = {
  bookId: Nullable<string>;
  clear?: ParticipantClear;
  describedBy?: string;
  disabled?: boolean;
  excludedIds: readonly string[];
  id: string;
  indicator?: LucideIcon;
  invalid: boolean;
  noMatchesHint?: string;
  onBlur: () => void;
  onChange: ParticipantPick;
  onOpenChange?: (open: boolean) => void;
  open?: boolean;
  placeholder?: string;
  ref?: Ref<HTMLButtonElement>;
  value: Nullable<RelationshipParticipant>;
  valueFit?: RelationshipParticipantLineFit;
  valueView?: ComponentType<RelationshipPickerValueViewProps>;
};

export function RelationshipParticipantPicker({
  bookId,
  clear,
  describedBy,
  disabled = false,
  excludedIds,
  id,
  indicator: Indicator = ChevronsUpDown,
  invalid,
  noMatchesHint,
  onBlur,
  onChange,
  onOpenChange,
  open: controlledOpen,
  placeholder,
  ref,
  value,
  valueFit = "truncate",
  valueView: ValueView = RelationshipParticipantChip,
}: RelationshipParticipantPickerProps) {
  const t = useTranslations("relationships.editor.picker");
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const [isFullNameShown, setIsFullNameShown] = useState(false);
  const nameRef = useRef<Nullable<HTMLSpanElement>>(null);
  const fullNameId = useId();
  const open = controlledOpen ?? uncontrolledOpen;
  const isFullNameOpen = isFullNameShown && !open && value !== null;
  const visibleClear = value === null ? undefined : clear;
  const descriptionIds = [describedBy, isFullNameOpen ? fullNameId : undefined]
    .filter((descriptionId) => descriptionId !== undefined)
    .join(" ");

  function toggle(next: boolean) {
    setUncontrolledOpen(next);
    onOpenChange?.(next);
    if (!next) onBlur();
  }

  function showFullNameWhenClamped(next: boolean) {
    setIsFullNameShown(next && hasClampedParticipantName(nameRef.current));
  }

  function pick(participant: RelationshipParticipant) {
    onChange(participant);
    toggle(false);
  }

  return (
    <Popover onOpenChange={toggle} open={open}>
      <div className="relative w-full">
        <Tooltip onOpenChange={showFullNameWhenClamped} open={isFullNameOpen}>
          <PopoverTrigger asChild>
            <TooltipTrigger asChild>
              <Button
                aria-describedby={descriptionIds === "" ? undefined : descriptionIds}
                aria-expanded={open}
                aria-invalid={invalid}
                className={cn(
                  "w-full justify-between gap-2 px-3 font-normal",
                  FIELD_TRIGGER_BORDER,
                  PARTICIPANT_PICKER.triggerFit[valueFit],
                  visibleClear !== undefined && "pr-12 sm:pr-10",
                )}
                data-relationship-autofocus=""
                disabled={disabled || bookId === null}
                id={id}
                ref={ref}
                role="combobox"
                type="button"
                variant="outline"
              >
                {value === null ? (
                  <span className="truncate text-muted-foreground">
                    {placeholder ?? t("placeholder")}
                  </span>
                ) : (
                  <ValueView lineFit={valueFit} participant={value} textRef={nameRef} />
                )}
                <Indicator aria-hidden className="text-muted-foreground" />
              </Button>
            </TooltipTrigger>
          </PopoverTrigger>
          {value === null ? null : (
            <TooltipContent className="max-w-80 break-words" id={fullNameId}>
              {value.name}
            </TooltipContent>
          )}
        </Tooltip>
        {visibleClear === undefined ? null : (
          <ParticipantClearButton clear={visibleClear} disabled={disabled || bookId === null} />
        )}
      </div>
      <PopoverContent
        align="start"
        className="max-h-(--radix-popover-content-available-height) w-(--radix-popover-trigger-width) min-w-64 p-0"
      >
        <ParticipantSearchPanel
          bookId={bookId}
          excludedIds={excludedIds}
          noMatchesHint={noMatchesHint}
          onPick={pick}
          selectedId={value?.id ?? null}
        />
      </PopoverContent>
    </Popover>
  );
}

function ParticipantClearButton({
  clear,
  disabled,
}: {
  clear: ParticipantClear;
  disabled: boolean;
}) {
  const button = (
    <Button
      aria-label={clear.label}
      className="absolute inset-y-0 right-0.5 my-auto size-11 text-muted-foreground sm:right-1.5 sm:size-7"
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        clear.onClear();
      }}
      size="icon-sm"
      type="button"
      variant="ghost"
    >
      <UiIcon name="x" size={16} />
    </Button>
  );
  if (clear.hint === undefined) return button;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent>{clear.hint}</TooltipContent>
    </Tooltip>
  );
}

function ParticipantResults({
  onPick,
  search,
  selectedId,
}: {
  onPick: ParticipantPick;
  search: RelationshipRosterSearch;
  selectedId: Nullable<string>;
}) {
  const t = useTranslations("relationships.editor.picker");
  const { state } = search;
  const { onScroll, scrollRef } = useInfiniteScroll({
    hasNextPage: search.hasNextPage,
    isFetchingNextPage: search.isFetchingNextPage,
    itemCount: state.kind === "results" ? state.participants.length : 0,
    onLoadMore: search.fetchNextPage,
  });

  return (
    <CommandList
      aria-busy={state.kind === "loading" || search.isFetchingNextPage}
      label={t("results")}
      onScroll={onScroll}
      ref={scrollRef}
    >
      {state.kind === "results"
        ? state.participants.map((participant) => (
            <CommandItem
              className="min-h-11 cursor-pointer sm:min-h-0"
              data-checked={participant.id === selectedId}
              disabled={state.isStale}
              key={`${participant.id}:${state.isStale ? "stale" : "fresh"}`}
              onSelect={() => onPick(participant)}
              value={participant.id}
            >
              <RelationshipParticipantChip
                avatarSize="default"
                lineFit="wrap"
                participant={participant}
              />
            </CommandItem>
          ))
        : null}
      {state.kind === "error" || search.isLoadMoreError ? (
        <PickerRetryItem onRetry={search.retry} />
      ) : null}
    </CommandList>
  );
}

function ParticipantSearchPanel({
  bookId,
  excludedIds,
  noMatchesHint,
  onPick,
  selectedId,
}: {
  bookId: Nullable<string>;
  excludedIds: readonly string[];
  noMatchesHint: string | undefined;
  onPick: ParticipantPick;
  selectedId: Nullable<string>;
}) {
  const t = useTranslations("relationships.editor.picker");
  const [query, setQuery] = useState("");
  const search = useRelationshipRosterSearch({ bookId, excludedIds, search: query });
  const term = query.trim();

  return (
    <Command label={t("search")} shouldFilter={false}>
      <CommandInput
        maxLength={PARTICIPANT_PICKER.searchMaxLength}
        onValueChange={setQuery}
        placeholder={t("search")}
        value={query}
      />
      <PickerStatus
        loadMoreErrorText={t("loadMoreError")}
        message={toStatusMessage({
          isBrowsing: term === "",
          noMatchesHint,
          state: search.state,
          t,
        })}
        pagination={search}
      />
      <ParticipantResults
        key={`${bookId ?? ""}:${term}`}
        onPick={onPick}
        search={search}
        selectedId={selectedId}
      />
    </Command>
  );
}

function toStatusMessage({
  isBrowsing,
  noMatchesHint,
  state,
  t,
}: {
  isBrowsing: boolean;
  noMatchesHint: string | undefined;
  state: RelationshipRosterSearchState;
  t: ReturnType<typeof useTranslations<"relationships.editor.picker">>;
}): Nullable<PickerStatusMessage> {
  switch (state.kind) {
    case "empty":
      if (isBrowsing) return { text: t("emptyBook"), tone: "info" };
      return { hint: noMatchesHint, text: t("empty"), tone: "info" };
    case "error":
      return { text: t("error"), tone: "error" };
    case "hint":
      return { text: t("hint"), tone: "info" };
    case "loading":
      return { text: t("loading"), tone: "progress" };
    case "no-book":
      return { text: t("noBook"), tone: "info" };
    case "results":
      return null;
    default:
      return assertNever(state);
  }
}
