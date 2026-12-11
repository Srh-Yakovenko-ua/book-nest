"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { useFittedLineClamp } from "@/hooks/use-fitted-line-clamp";
import { cn } from "@/lib/utils";

import type { NoteCardLayout } from "./note-card-layout";

import { NOTE_CARD_LAYOUT } from "./note-card-layout";

type NotePreviewProps = {
  layout: NoteCardLayout;
  onExpand: (trigger: HTMLButtonElement) => void;
  text: string;
  title: Nullable<string>;
  titleAs: NoteTitleAs;
};

type NoteTitleAs = "h3" | "h4";

type NoteTitleProps = {
  as: NoteTitleAs;
  className?: string;
  layout: NoteCardLayout;
  title: string;
};

export function NotePreview({ layout, onExpand, text, title, titleAs }: NotePreviewProps) {
  const t = useTranslations("notes.card");
  const { isClamped, ref } = useFittedLineClamp<HTMLParagraphElement>(text);

  return (
    <div className="flex min-w-0 flex-col items-start gap-1.5">
      {title === null ? null : (
        <NoteTitle as={titleAs} className="w-full" layout={layout} title={title} />
      )}
      <p
        className={cn(
          "w-full text-sm leading-relaxed wrap-anywhere whitespace-pre-line text-foreground",
          NOTE_CARD_LAYOUT[layout].preview,
        )}
        ref={ref}
      >
        {text}
      </p>
      {isClamped ? (
        <Button
          className="h-auto p-0"
          onClick={(event) => onExpand(event.currentTarget)}
          size="sm"
          variant="link"
        >
          {t("showFull")}
        </Button>
      ) : null}
    </div>
  );
}

export function NoteTitle({ as: Heading, className, layout, title }: NoteTitleProps) {
  return (
    <Heading
      className={cn(
        "min-w-0 font-heading leading-snug font-semibold wrap-anywhere text-ink",
        NOTE_CARD_LAYOUT[layout].title,
        className,
      )}
    >
      {title}
    </Heading>
  );
}
