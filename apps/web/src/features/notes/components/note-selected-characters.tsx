"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useWrappedRows } from "@/hooks/use-wrapped-rows";
import { cn } from "@/lib/utils";

import type { NoteCharacterOption } from "../model/note-characters";

import { noteCharacterIdentity } from "../model/note-characters";
import { NoteCharacterAvatar } from "./note-character-chips";
import { NOTE_FORM_FIELD_IDS } from "./note-form-field-ids";

const SELECTED_CHARACTERS = {
  collapsedRows: 2,
} as const;

export function NoteSelectedCharacters({
  fixedCharacterId,
  onRemove,
  selected,
}: {
  fixedCharacterId: Nullable<string>;
  onRemove: (id: string) => void;
  selected: readonly NoteCharacterOption[];
}) {
  const t = useTranslations("notes.form.characters");
  const [isExpanded, setExpanded] = useState(false);
  const { listRef, overflow } = useWrappedRows<HTMLUListElement>({
    itemsKey: selected.map((option) => `${option.id}:${noteCharacterIdentity(option)}`).join("|"),
    maxRows: SELECTED_CHARACTERS.collapsedRows,
  });
  const visibleCount =
    overflow === null || isExpanded ? selected.length : Math.max(overflow.visibleCount, 1);
  const hiddenCount = Math.max(selected.length - visibleCount, 0);

  return (
    <>
      <ul
        aria-label={t("selected")}
        className={cn("flex min-w-0 flex-wrap gap-1.5", hiddenCount > 0 && "overflow-hidden")}
        ref={listRef}
        style={hiddenCount > 0 ? { maxHeight: overflow?.height } : undefined}
      >
        {selected.map((option, index) => (
          <li
            className={cn(
              "inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-full border border-border bg-secondary/40 py-0.5 pl-0.5 text-sm",
              option.isUnavailable && "border-destructive text-destructive",
              index >= visibleCount && "invisible",
            )}
            data-overflowing={index >= visibleCount ? "" : undefined}
            key={option.id}
          >
            <NoteCharacterAvatar option={option} />
            <span className="min-w-0 wrap-anywhere">{noteCharacterIdentity(option)}</span>
            {option.id === fixedCharacterId ? (
              <FixedCharacterMark />
            ) : (
              <Button
                aria-label={t("remove", { name: noteCharacterIdentity(option) })}
                className="rounded-full max-sm:size-11"
                onClick={(event) => {
                  const focusTarget = focusTargetAfterChipRemoval(event.currentTarget);
                  onRemove(option.id);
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
      {overflow === null ? null : (
        <Button
          aria-expanded={isExpanded}
          className="max-sm:min-h-11"
          onClick={() => setExpanded((current) => !current)}
          size="sm"
          type="button"
          variant="ghost"
        >
          {isExpanded ? t("showLess") : t("showMore", { count: hiddenCount })}
        </Button>
      )}
    </>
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
    chipList === null
      ? []
      : [...chipList.querySelectorAll<HTMLButtonElement>("li:not([data-overflowing]) > button")];
  const removedIndex = removeButtons.indexOf(removeButton);
  return (
    removeButtons[removedIndex + 1] ??
    removeButtons[removedIndex - 1] ??
    document.getElementById(NOTE_FORM_FIELD_IDS.characters)
  );
}
