"use client";

import type { NoteCharacterView } from "@app/shared";

import { useTranslations } from "next-intl";

import { TooltipHint } from "@/components/tooltip-hint";
import { TruncatedText } from "@/components/truncated-text";
import {
  Avatar,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
  AvatarImage,
} from "@/components/ui/avatar";
import { Link } from "@/i18n/navigation";

import type { NoteCharacterCounter, NoteCharacterOption } from "../model/note-characters";

import {
  hiddenCharacterCounters,
  NOTE_CHARACTER_AVATARS,
  noteCharacterHref,
  noteCharacterOption,
} from "../model/note-characters";

type NoteCharacterAvatarsProps = {
  bookId: string;
  characters: readonly NoteCharacterView[];
  summary: NoteCharacterSummary;
};

type NoteCharacterChipsProps = {
  bookId: string;
  characters: readonly NoteCharacterView[];
  excludedCharacterId?: string;
  summary?: NoteCharacterSummary;
};

type NoteCharacterSummary = {
  limit: number;
  onShowAll: (trigger: HTMLButtonElement) => void;
};

const NARROW_HIDDEN_CLASS = "hidden sm:block";

const COUNTER_CLASS = {
  every: undefined,
  narrow: "sm:hidden",
  wide: NARROW_HIDDEN_CLASS,
} as const satisfies Record<NoteCharacterCounter["viewport"], string | undefined>;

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
  summary,
}: NoteCharacterChipsProps) {
  const t = useTranslations("notes.characters");
  const shown = characters.filter(({ characterId }) => characterId !== excludedCharacterId);
  if (shown.length === 0) return null;

  if (summary !== undefined && shown.length > 1) {
    return <NoteCharacterAvatars bookId={bookId} characters={shown} summary={summary} />;
  }

  return (
    <ul aria-label={t("listLabel")} className="flex min-w-0 flex-wrap items-center gap-1.5">
      {shown.map((character) => {
        const option = noteCharacterOption(character);
        return (
          <li className="min-w-0" key={option.id}>
            <Link
              className="pointer-events-auto inline-flex max-w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-secondary/40 py-0.5 pr-2.5 pl-0.5 text-xs text-foreground transition-colors hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              href={noteCharacterHref({ bookId, characterId: option.id })}
            >
              <NoteCharacterAvatar option={option} />
              {summary === undefined ? (
                <span className="min-w-0 wrap-anywhere">{option.name}</span>
              ) : (
                <TruncatedText text={option.name} />
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function NoteCharacterAvatars({ bookId, characters, summary }: NoteCharacterAvatarsProps) {
  const t = useTranslations("notes.characters");
  const counters = hiddenCharacterCounters({ limit: summary.limit, total: characters.length });

  return (
    <AvatarGroup className="shrink-0">
      <ul aria-label={t("listLabel")} className="flex flex-nowrap items-center gap-1.5">
        {characters.slice(0, summary.limit).map((character, index) => {
          const option = noteCharacterOption(character);
          return (
            <li
              className={
                index < NOTE_CHARACTER_AVATARS.narrowLimit ? undefined : NARROW_HIDDEN_CLASS
              }
              key={option.id}
            >
              <TooltipHint label={option.name}>
                <Link
                  aria-label={option.name}
                  className="pointer-events-auto block cursor-pointer rounded-full focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  href={noteCharacterHref({ bookId, characterId: option.id })}
                >
                  <NoteCharacterAvatar option={option} />
                </Link>
              </TooltipHint>
            </li>
          );
        })}
        {counters.map(({ hiddenCount, viewport }) => (
          <li className={COUNTER_CLASS[viewport]} key={viewport}>
            <AvatarGroupCount className="min-w-6 text-xs ring-0 group-has-data-[size=sm]/avatar-group:w-auto">
              <TooltipHint label={t("hiddenCount", { count: hiddenCount })}>
                <button
                  aria-label={t("showAll", { count: hiddenCount })}
                  className="pointer-events-auto h-full min-w-6 cursor-pointer rounded-full px-1 tabular-nums transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  onClick={(event) => summary.onShowAll(event.currentTarget)}
                  type="button"
                >
                  +{hiddenCount}
                </button>
              </TooltipHint>
            </AvatarGroupCount>
          </li>
        ))}
      </ul>
    </AvatarGroup>
  );
}
