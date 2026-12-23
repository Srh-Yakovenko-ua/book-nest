import type { EntityNotesView } from "@app/shared";

import { EntityNotesViewSchema } from "@app/shared";

import { assertNever } from "@/lib/assert-never";
import {
  noteControllerListBookNotes,
  noteControllerListSeriesNotes,
} from "@/shared/api/generated/endpoints/notes/notes";

import type { NoteEntityRef } from "../model/note-entity";

export async function readEntityNotes(entity: NoteEntityRef): Promise<EntityNotesView> {
  switch (entity.type) {
    case "book":
      return EntityNotesViewSchema.parse(await noteControllerListBookNotes(entity.book.id));
    case "series":
      return EntityNotesViewSchema.parse(await noteControllerListSeriesNotes(entity.series.id));
    default:
      return assertNever(entity);
  }
}
