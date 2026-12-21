"use client";

import type { NoteView } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";

import {
  NoteFullViewDialog,
  useNoteFullView,
  useNoteRediscoveryImpressions,
  useNoteToggles,
  useRecordImpressionWhenVisible,
} from "@/features/notes";
import { cn } from "@/lib/utils";

import type { HomeNoteMemory } from "../model/home-memory";

import { useHomeMemoryReveal } from "../hooks/use-home-memory-reveal";
import { HomeMemoryBookLine, HomeMemoryFooter } from "./home-memory-details";
import { HomeMemoryFavoriteToggle } from "./home-memory-favorite-toggle";
import { HomeMemoryFrame } from "./home-memory-frame";
import { HomeMemorySpoiler, HomeMemorySpoilerHide } from "./home-memory-spoiler";

export function HomeMemoryNote({ memory, notice }: { memory: HomeNoteMemory; notice: ReactNode }) {
  const t = useTranslations("common.spoiler");
  const { note, source } = memory;
  const { announcement, focusWhenToggled, hide, reveal, visibility } = useHomeMemoryReveal({
    isSpoiler: note.isSpoiler,
    version: JSON.stringify([note.title, note.text, note.chapter]),
  });
  const toggles = useNoteToggles(note);
  const fullView = useNoteFullView();
  const recordImpression = useNoteRediscoveryImpressions();
  const isHidden = visibility === "hidden";

  return (
    <HomeMemoryFrame
      action={
        isHidden ? null : (
          <HomeMemoryFavoriteToggle
            isFavorite={note.isFavorite}
            isPending={toggles.isPending}
            onToggle={toggles.toggleFavorite}
          />
        )
      }
    >
      {notice}
      {isHidden ? (
        <HomeMemorySpoiler buttonRef={focusWhenToggled} label={t("showNote")} onClick={reveal} />
      ) : (
        <NoteMemoryText
          impressionKey={memory.impressionKey}
          note={note}
          recordImpression={recordImpression}
        />
      )}

      <HomeMemoryBookLine
        authors={source.authors.map((author) => author.name).join(", ")}
        bookId={source.id}
        bookTitle={source.title}
        chapter={isHidden ? null : note.chapter}
        page={isHidden ? null : note.page}
      />

      <HomeMemoryFooter
        createdAt={note.createdAt}
        hideAction={
          visibility === "revealed" ? (
            <HomeMemorySpoilerHide
              buttonRef={focusWhenToggled}
              label={t("hideNote")}
              onClick={hide}
            />
          ) : null
        }
        onOpenFull={isHidden ? null : fullView.openFrom}
      />

      <p className="sr-only" role="status">
        {announcement}
      </p>

      <NoteFullViewDialog
        note={note}
        onOpenChange={fullView.onOpenChange}
        open={fullView.isOpen}
        triggerRef={fullView.triggerRef}
      />
    </HomeMemoryFrame>
  );
}

function NoteMemoryText({
  impressionKey,
  note,
  recordImpression,
}: {
  impressionKey: string;
  note: NoteView;
  recordImpression: (impressionKey: string) => void;
}) {
  const textRef = useRecordImpressionWhenVisible<HTMLDivElement>({
    impressionKey,
    recordImpression,
  });
  const title = note.title?.trim() ?? "";

  return (
    <div className="flex min-w-0 flex-col gap-1.5" ref={textRef}>
      {title.length === 0 ? null : (
        <h3 className="line-clamp-2 font-heading text-base leading-snug font-semibold wrap-anywhere text-ink">
          {title}
        </h3>
      )}
      <p
        className={cn(
          "text-sm leading-relaxed wrap-anywhere whitespace-pre-line text-foreground",
          title.length === 0 ? "line-clamp-4" : "line-clamp-3",
        )}
      >
        {note.text}
      </p>
    </div>
  );
}
