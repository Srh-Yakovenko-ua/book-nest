"use client";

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
  titleId?: string;
};

export function NotePreview({ layout, onExpand, text, titleId }: NotePreviewProps) {
  const t = useTranslations("notes.card");
  const { isClamped, ref } = useFittedLineClamp<HTMLParagraphElement>(text);

  return (
    <div className="flex min-w-0 flex-col items-start gap-1.5">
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
          aria-describedby={titleId}
          className="relative z-10 h-auto p-0"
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
