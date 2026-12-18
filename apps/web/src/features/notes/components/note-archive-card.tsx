"use client";

import type { NoteView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { type RefObject, useId, useRef, useState } from "react";
import { toast } from "sonner";

import { UiIcon } from "@/components/icons";
import { TooltipHint } from "@/components/tooltip-hint";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { NoteCardLayout } from "./note-card-layout";

import { useDeleteNote } from "../api/use-delete-note";
import { useUpdateNote } from "../api/use-update-note";
import { useNoteFullView } from "../hooks/use-note-full-view";
import { useNoteToggles } from "../hooks/use-note-toggles";
import { noteCategoryLabel } from "../model/note-category-label";
import { linkedCharacterIds } from "../model/note-characters";
import { noteEntityRefFromNote } from "../model/note-entity";
import { DeleteNoteDialog } from "./delete-note-dialog";
import { NoteActionsMenu } from "./note-actions-menu";
import { NOTE_CARD_FOCUS_TARGET, NOTE_CARD_HINT_LAYER, NOTE_CARD_LAYOUT } from "./note-card-layout";
import { NoteCategoryBadge } from "./note-category-badge";
import { NoteCharacterChips } from "./note-character-chips";
import { NoteEntityHeader } from "./note-entity-header";
import { NoteEntityLocation } from "./note-entity-location";
import { NoteFormDialog } from "./note-form-dialog";
import { NoteFullViewDialog } from "./note-full-view-dialog";
import { NoteOpenTrigger } from "./note-open-trigger";
import { NotePreview } from "./note-preview";
import { NoteSpoilerGate } from "./note-spoiler-gate";
import { UnlinkNoteCharacterDialog } from "./unlink-note-character-dialog";

export type NoteCardCharacterContext = {
  characterId: string;
  onLeave: () => void;
  showsBook: boolean;
};

type NoteArchiveCardProps = {
  characterContext?: NoteCardCharacterContext;
  deleteFocusFallbackRef?: RefObject<Nullable<HTMLElement>>;
  layout: NoteCardLayout;
  note: NoteView;
};

export function NoteArchiveCard({
  characterContext,
  deleteFocusFallbackRef,
  layout,
  note,
}: NoteArchiveCardProps) {
  const t = useTranslations("notes");
  const tCategories = useTranslations("notes.categories");
  const [isEditOpen, setEditOpen] = useState(false);
  const [isDeleteOpen, setDeleteOpen] = useState(false);
  const [isUnlinkOpen, setUnlinkOpen] = useState(false);
  const [hasOpenedHiddenText, setOpenedHiddenText] = useState(false);
  const articleRef = useRef<HTMLElement>(null);
  const menuTriggerRef = useRef<Nullable<HTMLButtonElement>>(null);
  const isUnlinkConfirmedRef = useRef(false);
  const isDeleteSubmittingRef = useRef(false);
  const deletedFocusTargetRef = useRef<Nullable<Element>>(null);
  const titleId = useId();

  const toggles = useNoteToggles(note);
  const deleteNote = useDeleteNote();
  const unlinkNote = useUpdateNote();
  const fullView = useNoteFullView();

  const entity = noteEntityRefFromNote(note);
  const hasEntityHeader =
    layout !== "embedded" && entity !== null && (characterContext?.showsBook ?? true);
  const linkedIds = linkedCharacterIds(note);
  const canUnlink =
    characterContext !== undefined && linkedIds.includes(characterContext.characterId);
  const category = noteCategoryLabel(note, (value) => tCategories(value));
  const isTitleBesideActions = !hasEntityHeader && category === null;
  const isTextHidden = note.isSpoiler && !hasOpenedHiddenText;

  function openHiddenText(trigger: HTMLButtonElement) {
    setOpenedHiddenText(true);
    fullView.openFrom(trigger);
  }

  async function onConfirmDelete() {
    if (isDeleteSubmittingRef.current) return;
    isDeleteSubmittingRef.current = true;
    deletedFocusTargetRef.current = neighbourNoteControl(articleRef.current);
    try {
      await deleteNote.mutateAsync(note);
      toast.success(t("toast.deleted"));
      setDeleteOpen(false);
    } catch {
      deletedFocusTargetRef.current = null;
      isDeleteSubmittingRef.current = false;
      toast.error(t("toast.deleteError"));
    }
  }

  function returnFocusAfterDeleteDialog(event: Event) {
    event.preventDefault();
    if (!isDeleteSubmittingRef.current) {
      menuTriggerRef.current?.focus();
      return;
    }
    const neighbour = deletedFocusTargetRef.current;
    if (neighbour instanceof HTMLElement && neighbour.isConnected) {
      neighbour.focus();
      return;
    }
    if (characterContext !== undefined) {
      characterContext.onLeave();
      return;
    }
    deleteFocusFallbackRef?.current?.focus({ preventScroll: true });
  }

  async function onConfirmUnlink() {
    if (characterContext === undefined || isUnlinkConfirmedRef.current) return;
    isUnlinkConfirmedRef.current = true;
    try {
      await unlinkNote.mutateAsync({
        input: {
          characterIds: linkedIds.filter((id) => id !== characterContext.characterId),
        },
        noteId: note.id,
      });
      toast.success(t("toast.unlinked"));
      setUnlinkOpen(false);
    } catch {
      isUnlinkConfirmedRef.current = false;
      toast.error(t("toast.unlinkError"));
    }
  }

  function returnFocusAfterUnlinkDialog(event: Event) {
    if (characterContext === undefined) return;
    event.preventDefault();
    const menuTrigger = menuTriggerRef.current;
    if (!isUnlinkConfirmedRef.current && menuTrigger?.isConnected) {
      menuTrigger.focus();
      return;
    }
    characterContext.onLeave();
  }

  const openTrigger = note.isSpoiler ? null : (
    <NoteOpenTrigger
      layout={layout}
      onOpen={fullView.openFrom}
      title={note.title}
      titleAs={hasEntityHeader ? "h4" : "h3"}
      titleId={titleId}
    />
  );

  return (
    <article className={NOTE_CARD_LAYOUT[layout].shell} ref={articleRef}>
      <div className="flex min-w-0 items-start gap-2">
        <div className="flex min-h-8 min-w-0 flex-1 flex-col items-start justify-center gap-2">
          {hasEntityHeader ? <NoteEntityHeader entity={entity} placement="card" /> : null}
          {category === null ? null : (
            <NoteCategoryBadge category={category} className={NOTE_CARD_HINT_LAYER} />
          )}
          {isTitleBesideActions ? openTrigger : null}
        </div>

        <div className="relative z-10 flex min-h-8 shrink-0 items-center gap-0.5">
          <TooltipHint label={t(note.isPinned ? "card.hints.unpin" : "card.hints.pin")}>
            <Button
              aria-disabled={toggles.isPending}
              aria-label={t("actions.pin")}
              aria-pressed={note.isPinned}
              className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
              onClick={toggles.togglePin}
              size="icon-sm"
              variant="ghost"
            >
              <UiIcon
                className={note.isPinned ? "text-primary" : "text-muted-foreground"}
                fill={note.isPinned ? "currentColor" : "none"}
                name="bookmark"
                size={16}
              />
            </Button>
          </TooltipHint>
          <TooltipHint label={t(note.isFavorite ? "card.hints.unfavorite" : "card.hints.favorite")}>
            <Button
              aria-disabled={toggles.isPending}
              aria-label={t("actions.favorite")}
              aria-pressed={note.isFavorite}
              className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
              onClick={toggles.toggleFavorite}
              size="icon-sm"
              variant="ghost"
            >
              <UiIcon
                className={note.isFavorite ? "text-favorite" : "text-muted-foreground"}
                name={note.isFavorite ? "heart-fill" : "heart"}
                size={16}
              />
            </Button>
          </TooltipHint>
          <NoteActionsMenu
            isTextHidden={isTextHidden}
            onDelete={() => setDeleteOpen(true)}
            onEdit={entity === null ? null : () => setEditOpen(true)}
            onUnlink={canUnlink ? () => setUnlinkOpen(true) : undefined}
            triggerRef={menuTriggerRef}
          />
        </div>
      </div>

      {isTitleBesideActions ? null : openTrigger}

      {note.isSpoiler ? (
        <NoteSpoilerGate entityType={note.entityType} layout={layout} onOpen={openHiddenText} />
      ) : (
        <NotePreview
          layout={layout}
          onExpand={fullView.openFrom}
          text={note.text}
          titleId={note.title === null ? undefined : titleId}
        />
      )}

      <div
        className={cn(
          NOTE_CARD_HINT_LAYER,
          "flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 empty:hidden",
        )}
      >
        <NoteEntityLocation note={note} placement="card" />
        {note.book === null || note.isSpoiler ? null : (
          <NoteCharacterChips
            bookId={note.book.id}
            characters={note.characters}
            excludedCharacterId={characterContext?.characterId}
            summary={{
              limit: NOTE_CARD_LAYOUT[layout].avatarLimit,
              onShowAll: fullView.openFrom,
            }}
          />
        )}
      </div>

      <NoteFullViewDialog
        note={note}
        onOpenChange={fullView.onOpenChange}
        open={fullView.isOpen}
        triggerRef={fullView.triggerRef}
      />

      {entity === null ? null : (
        <NoteFormDialog
          onOpenChange={setEditOpen}
          open={isEditOpen}
          returnFocusRef={menuTriggerRef}
          target={{
            context:
              characterContext === undefined
                ? undefined
                : { characterId: characterContext.characterId, onLeave: characterContext.onLeave },
            entity,
            mode: "edit",
            note,
          }}
        />
      )}

      <DeleteNoteDialog
        isDeleting={deleteNote.isPending}
        onCloseAutoFocus={returnFocusAfterDeleteDialog}
        onConfirm={() => void onConfirmDelete()}
        onOpenChange={(open) => {
          if (!open && !deleteNote.isPending) setDeleteOpen(false);
        }}
        open={isDeleteOpen}
      />

      {characterContext === undefined ? null : (
        <UnlinkNoteCharacterDialog
          isUnlinking={unlinkNote.isPending}
          onCloseAutoFocus={returnFocusAfterUnlinkDialog}
          onConfirm={() => void onConfirmUnlink()}
          onOpenChange={(open) => {
            if (!open && !unlinkNote.isPending) setUnlinkOpen(false);
          }}
          open={isUnlinkOpen}
        />
      )}
    </article>
  );
}

function neighbourNoteControl(article: Nullable<HTMLElement>): Nullable<Element> {
  const item = article?.closest("li");
  const neighbour = item?.nextElementSibling ?? item?.previousElementSibling ?? null;
  return neighbour?.querySelector(NOTE_CARD_FOCUS_TARGET) ?? null;
}
