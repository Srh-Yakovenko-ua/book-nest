"use client";

import type { NoteBookPreview, NoteEntityType, NoteView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import { FieldError } from "@/components/ui/field-error";
import { Label } from "@/components/ui/label";
import { assertNever } from "@/lib/assert-never";

import type { NoteBookRef, NoteEntityRef } from "../model/note-entity";
import type { NoteFormControl, NoteFormErrors } from "../model/note-form-schema";

import {
  BookNoteChoiceField,
  BookNoteLinkedEntity,
  BookNoteLocationFields,
  BookNotePickerField,
} from "./book-note-form-adapter";
import { NOTE_FORM_FIELD_IDS } from "./note-form-field-ids";
import {
  SeriesNoteLinkedEntity,
  SeriesNotePickerField,
  SeriesNoteSavedLocationField,
} from "./series-note-form-adapter";

type NoteEntitySlotProps = {
  bookChoices: Nullable<readonly NoteBookPreview[]>;
  control: NoteFormControl;
  entityType: NoteEntityType;
  errors: NoteFormErrors;
  linkedEntity: Nullable<NoteEntityRef>;
  onBookRequest: (book: NoteBookRef) => void;
};

type NoteLocationSlotProps = {
  bookId: Nullable<string>;
  control: NoteFormControl;
  entityType: NoteEntityType;
  errors: NoteFormErrors;
  note: NoteView | undefined;
  pageMax: number;
};

export function NoteEntitySlot({
  bookChoices,
  control,
  entityType,
  errors,
  linkedEntity,
  onBookRequest,
}: NoteEntitySlotProps) {
  const t = useTranslations("notes.form");
  const error = errors.entity;

  if (linkedEntity !== null) {
    return (
      <div
        aria-describedby={error === undefined ? undefined : NOTE_FORM_FIELD_IDS.entityError}
        aria-labelledby={NOTE_FORM_FIELD_IDS.entityLabel}
        className="flex flex-col gap-2"
        role="group"
      >
        <Label id={NOTE_FORM_FIELD_IDS.entityLabel}>{t(`entityLabel.${linkedEntity.type}`)}</Label>
        <NoteLinkedEntity entity={linkedEntity} />
        <FieldError error={error} id={NOTE_FORM_FIELD_IDS.entityError} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <Label id={NOTE_FORM_FIELD_IDS.entityLabel}>
        {t(`entityLabel.${entityType}`)}{" "}
        <span aria-hidden className="text-destructive">
          *
        </span>
      </Label>
      {bookChoices === null ? (
        <NotePickerField
          control={control}
          entityType={entityType}
          error={error}
          onBookRequest={onBookRequest}
        />
      ) : (
        <BookNoteChoiceField
          books={bookChoices}
          control={control}
          error={error}
          onBookRequest={onBookRequest}
        />
      )}
      <FieldError error={error} id={NOTE_FORM_FIELD_IDS.entityError} />
    </div>
  );
}

export function NoteLocationSlot({
  bookId,
  control,
  entityType,
  errors,
  note,
  pageMax,
}: NoteLocationSlotProps) {
  switch (entityType) {
    case "book":
      return (
        <BookNoteLocationFields
          bookId={bookId}
          control={control}
          errors={errors}
          pageMax={pageMax}
        />
      );
    case "series":
      return note === undefined ? null : (
        <SeriesNoteSavedLocationField control={control} location={note} />
      );
    default:
      return assertNever(entityType);
  }
}

function NoteLinkedEntity({ entity }: { entity: NoteEntityRef }) {
  switch (entity.type) {
    case "book":
      return <BookNoteLinkedEntity book={entity.book} />;
    case "series":
      return <SeriesNoteLinkedEntity series={entity.series} />;
    default:
      return assertNever(entity);
  }
}

function NotePickerField({
  control,
  entityType,
  error,
  onBookRequest,
}: {
  control: NoteFormControl;
  entityType: NoteEntityType;
  error: NoteFormErrors["entity"];
  onBookRequest: (book: NoteBookRef) => void;
}) {
  switch (entityType) {
    case "book":
      return <BookNotePickerField control={control} error={error} onBookRequest={onBookRequest} />;
    case "series":
      return <SeriesNotePickerField control={control} error={error} />;
    default:
      return assertNever(entityType);
  }
}
