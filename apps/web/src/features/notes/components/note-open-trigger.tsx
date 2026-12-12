"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

import type { NoteCardLayout } from "./note-card-layout";

import { NOTE_CARD_LAYOUT } from "./note-card-layout";

type NoteOpenTriggerProps = {
  layout: NoteCardLayout;
  onOpen: (trigger: HTMLButtonElement) => void;
  title: Nullable<string>;
  titleAs: "h3" | "h4";
  titleId: string;
};

export function NoteOpenTrigger({
  layout,
  onOpen,
  title,
  titleAs: Heading,
  titleId,
}: NoteOpenTriggerProps) {
  const t = useTranslations("notes.card");
  const { title: titleClassName, triggerRadius } = NOTE_CARD_LAYOUT[layout];

  if (title === null) {
    return (
      <button
        aria-label={t("open")}
        className={cn(
          "absolute inset-0 cursor-pointer outline-hidden focus-visible:ring-3 focus-visible:ring-ring/50",
          triggerRadius.overlay,
        )}
        onClick={(event) => onOpen(event.currentTarget)}
        type="button"
      />
    );
  }

  return (
    <Heading
      className={cn(
        "w-full min-w-0 font-heading leading-snug font-semibold wrap-anywhere text-ink",
        titleClassName,
      )}
      id={titleId}
    >
      <button
        className={cn(
          "block w-full cursor-pointer text-left outline-hidden after:absolute after:inset-0 after:content-[''] focus-visible:after:ring-3 focus-visible:after:ring-ring/50",
          triggerRadius.stretched,
        )}
        onClick={(event) => onOpen(event.currentTarget)}
        type="button"
      >
        <span className="line-clamp-2">{title}</span>
      </button>
    </Heading>
  );
}
