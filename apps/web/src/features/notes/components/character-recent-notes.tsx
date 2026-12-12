"use client";

import type { NoteView, Nullable, Paginator } from "@app/shared";
import type { UseQueryResult } from "@tanstack/react-query";

import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { FormSection } from "@/features/books/components/form-section";
import { formatDate } from "@/lib/format";

import type { ShowHiddenCharacterNotes } from "../hooks/use-character-note-created-feedback";
import type { NoteCharacterContext } from "../model/note-characters";

import { useCharacterNoteCreatedFeedback } from "../hooks/use-character-note-created-feedback";
import { useSelectedNoteFullView } from "../hooks/use-note-full-view";
import { characterNoteCreateTarget } from "./character-notes-tab";
import { NoteEntityLocation } from "./note-entity-location";
import { NoteFormDialog } from "./note-form-dialog";
import { NoteFullViewDialog } from "./note-full-view-dialog";

const RECENT_NOTES = {
  skeletonCount: 2,
} as const;

type CharacterRecentNotesProps = {
  context: NoteCharacterContext;
  onOpenAll: () => void;
  onShowHiddenNotes: ShowHiddenCharacterNotes;
  preview: UseQueryResult<Paginator<NoteView>>;
};

export function CharacterRecentNotes({
  context,
  onOpenAll,
  onShowHiddenNotes,
  preview,
}: CharacterRecentNotesProps) {
  const t = useTranslations("notes.characterHub");
  const tArchive = useTranslations("notes.archive");
  const [isCreateOpen, setCreateOpen] = useState(false);
  const addButtonRef = useRef<Nullable<HTMLButtonElement>>(null);
  const isAddButtonFocusPendingRef = useRef(false);
  const [attachAddButton] = useState(() => (button: Nullable<HTMLButtonElement>) => {
    const previousButton = addButtonRef.current;
    addButtonRef.current = button;
    if (button === null) {
      isAddButtonFocusPendingRef.current =
        previousButton !== null && previousButton === document.activeElement;
      return;
    }
    if (!isAddButtonFocusPendingRef.current) return;
    isAddButtonFocusPendingRef.current = false;
    button.focus();
  });
  const fullView = useSelectedNoteFullView();
  const announceCreated = useCharacterNoteCreatedFeedback({
    characterId: context.character.id,
    onShowHidden: onShowHiddenNotes,
  });
  const notes = preview.data?.items ?? [];
  const totalCount = preview.data?.totalCount ?? 0;
  const viewedNote = notes.find((note) => note.id === fullView.note?.id) ?? null;

  const dialogs = (
    <>
      <NoteFormDialog
        onCreated={announceCreated}
        onOpenChange={setCreateOpen}
        open={isCreateOpen}
        returnFocusRef={addButtonRef}
        target={characterNoteCreateTarget(context)}
      />
      {viewedNote === null ? null : (
        <NoteFullViewDialog
          note={viewedNote}
          onOpenChange={fullView.onOpenChange}
          open={fullView.isOpen}
          triggerRef={fullView.triggerRef}
        />
      )}
    </>
  );

  if (preview.isSuccess && notes.length === 0) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-border p-5">
        <div className="flex flex-col gap-1">
          <h2 className="font-heading text-base font-semibold text-ink">{t("emptyTitle")}</h2>
          <p className="text-sm text-muted-foreground">{t("emptyDescription")}</p>
        </div>
        <Button
          onClick={() => setCreateOpen(true)}
          ref={attachAddButton}
          size="sm"
          variant="secondary"
        >
          <UiIcon name="plus" size={14} />
          {tArchive("addNote")}
        </Button>
        {dialogs}
      </div>
    );
  }

  return (
    <FormSection
      action={
        <Button
          onClick={() => setCreateOpen(true)}
          ref={attachAddButton}
          size="sm"
          variant="secondary"
        >
          <UiIcon name="plus" size={14} />
          {tArchive("addNote")}
        </Button>
      }
      icon="note"
      title={t("recentTitle")}
    >
      {preview.isError && preview.data === undefined ? (
        <div className="flex flex-col items-start gap-2" role="alert">
          <p className="text-sm text-muted-foreground">{t("error")}</p>
          <Button onClick={() => void preview.refetch()} size="sm" variant="outline">
            <UiIcon name="refresh" size={14} />
            {t("retry")}
          </Button>
        </div>
      ) : preview.data === undefined ? (
        <div aria-busy className="flex flex-col gap-2" role="status">
          <span className="sr-only">{t("loading")}</span>
          {Array.from({ length: RECENT_NOTES.skeletonCount }, (_, index) => (
            <Skeleton className="h-16 w-full rounded-lg" key={index} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col">
          <ul className="flex flex-col divide-y divide-border">
            {notes.map((note) => (
              <li className="py-1" key={note.id}>
                <RecentNoteItem
                  note={note}
                  onOpen={fullView.open}
                  showsBook={context.scope.kind === "global"}
                />
              </li>
            ))}
          </ul>
          <div className="flex justify-center border-t border-border pt-3">
            <Button
              className="relative h-auto p-0 after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2"
              onClick={onOpenAll}
              size="sm"
              variant="link"
            >
              {t("all", { count: totalCount })}
              <UiIcon name="arrow-right" size={14} />
            </Button>
          </div>
        </div>
      )}
      {dialogs}
    </FormSection>
  );
}

function RecentNoteItem({
  note,
  onOpen,
  showsBook,
}: {
  note: NoteView;
  onOpen: (note: NoteView, trigger: HTMLButtonElement) => void;
  showsBook: boolean;
}) {
  const t = useTranslations("notes.characterHub");
  const locale = useLocale();
  const heading = note.isSpoiler ? t("spoilerTitle") : (note.title ?? t("untitled"));

  return (
    <div className="relative -mx-2 flex min-w-0 flex-col gap-1 rounded-lg px-2 py-2.5 transition-colors hover:bg-accent">
      <h3 className="min-w-0 text-sm leading-snug font-semibold wrap-anywhere text-ink">
        <button
          className="w-full cursor-pointer text-left outline-hidden after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
          onClick={(event) => onOpen(note, event.currentTarget)}
          type="button"
        >
          <span className="line-clamp-1">{heading}</span>
        </button>
      </h3>
      {note.isSpoiler ? (
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <UiIcon name="eye-off" size={14} />
          {t("spoilerHint")}
        </p>
      ) : (
        <p className="line-clamp-2 text-sm leading-relaxed wrap-anywhere whitespace-pre-line text-muted-foreground">
          {note.text}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {showsBook && note.book !== null ? (
          <span className="min-w-0 truncate">{note.book.title}</span>
        ) : null}
        <NoteEntityLocation note={note} placement="card" />
        <time dateTime={note.createdAt}>{formatDate(note.createdAt, locale)}</time>
      </div>
    </div>
  );
}
