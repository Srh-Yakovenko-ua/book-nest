"use client";

import type { NoteCharacterView } from "@app/shared";

import { useTranslations } from "next-intl";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

import type { NoteCharacterOption } from "../model/note-characters";

import { noteCharacterHref, noteCharacterOption } from "../model/note-characters";

type NoteCharacterChipsProps = {
  bookId: string;
  characters: readonly NoteCharacterView[];
  excludedCharacterId?: string;
  limit?: number;
  onShowAll?: (trigger: HTMLButtonElement) => void;
};

const NOTE_CHARACTER_CHIP_CLASS =
  "inline-flex max-w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-secondary/40 py-0.5 pr-2.5 pl-0.5 text-xs text-foreground transition-colors hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

export function NoteCharacterAvatar({ option }: { option: NoteCharacterOption }) {
  return (
    <Avatar aria-hidden size="sm">
      {option.avatarUrl === null ? null : <AvatarImage alt="" src={option.avatarUrl} />}
      <AvatarFallback>{option.name.trim().charAt(0).toUpperCase()}</AvatarFallback>
    </Avatar>
  );
}

export function NoteCharacterChips({
  bookId,
  characters,
  excludedCharacterId,
  limit,
  onShowAll,
}: NoteCharacterChipsProps) {
  const t = useTranslations("notes.characters");
  const shown = characters.filter(({ characterId }) => characterId !== excludedCharacterId);
  if (shown.length === 0) return null;

  const visible = limit === undefined ? shown : shown.slice(0, limit);
  const hiddenCount = shown.length - visible.length;

  return (
    <ul aria-label={t("listLabel")} className="flex min-w-0 flex-wrap items-center gap-1.5">
      {visible.map((character) => {
        const option = noteCharacterOption(character);
        return (
          <li className="min-w-0" key={character.characterId}>
            <Link
              className={NOTE_CHARACTER_CHIP_CLASS}
              href={noteCharacterHref({ bookId, characterId: character.characterId })}
              onClick={(event) => event.stopPropagation()}
            >
              <NoteCharacterAvatar option={option} />
              <span className={cn("min-w-0", limit === undefined ? "wrap-anywhere" : "truncate")}>
                {option.name}
              </span>
            </Link>
          </li>
        );
      })}
      {hiddenCount > 0 && onShowAll !== undefined ? (
        <li>
          <button
            aria-label={t("showAll", { count: hiddenCount })}
            className={cn(NOTE_CHARACTER_CHIP_CLASS, "px-2.5 text-muted-foreground")}
            onClick={(event) => onShowAll(event.currentTarget)}
            type="button"
          >
            +{hiddenCount}
          </button>
        </li>
      ) : null}
    </ul>
  );
}
