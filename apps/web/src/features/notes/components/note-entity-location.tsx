"use client";

import type { NoteView } from "@app/shared";

import { assertNever } from "@/lib/assert-never";

import type { NoteLocation } from "../model/note-location";
import type { NoteEntityPlacement } from "./note-entity-placement";

import { BookNoteLocation } from "./book-note-location";
import { SeriesNoteSavedLocation } from "./series-note-saved-location";

type NoteEntityLocationProps = {
  note: NoteView;
  placement: NoteEntityPlacement;
};

export function NoteEntityLocation({ note, placement }: NoteEntityLocationProps) {
  switch (note.entityType) {
    case "book":
      return (
        <BookNoteLocation location={visibleLocation({ note, placement })} placement={placement} />
      );
    case "series":
      return placement === "fullView" ? <SeriesNoteSavedLocation location={note} /> : null;
    default:
      return assertNever(note.entityType);
  }
}

function visibleLocation({ note, placement }: NoteEntityLocationProps): NoteLocation {
  if (placement === "card" && note.isSpoiler) return { chapter: null, page: note.page };
  return note;
}
