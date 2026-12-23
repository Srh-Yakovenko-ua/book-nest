"use client";

import type { NoteBookPreview, NoteEntityType, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import { FormFieldLabel } from "@/components/form-field-label";
import { FieldError } from "@/components/ui/field-error";
import { Label } from "@/components/ui/label";
import { assertNever } from "@/lib/assert-never";

import type { NoteBookRef, NoteEntityRef } from "../model/note-entity";
import type { NoteFormControl, NoteFormErrors } from "../model/note-form-schema";
import type { NoteLocation } from "../model/note-location";

import {
  BookNoteChapterField,
  BookNoteChoiceField,
  BookNoteLinkedEntity,
  BookNotePageField,
  BookNotePickerField,
} from "./book-note-form-adapter";
import { NOTE_FORM_FIELD_IDS } from "./note-form-field-ids";
import {
  SeriesNoteLinkedEntity,
  SeriesNotePickerField,
  SeriesNoteSavedLocationField,
} from "./series-note-form-adapter";

type NoteChapterSlotProps = {
  bookId: Nullable<string>;
  control: NoteFormControl;
  entityType: NoteEntityType;
  errors: NoteFormErrors;
};

type NoteEntitySlotProps = {
  bookChoices: Nullable<readonly NoteBookPreview[]>;
  control: NoteFormControl;
  entityType: NoteEntityType;
  errors: NoteFormErrors;
  linkedEntity: Nullable<NoteEntityRef>;
  onBookRequest: (book: NoteBookRef) => void;
};

type NoteLocationSlotProps = {
  control: NoteFormControl;
  entityType: NoteEntityType;
  errors: NoteFormErrors;
  pageMax: number;
  savedLocation: Nullable<NoteLocation>;
};

export function NoteChapterSlot({ bookId, control, entityType, errors }: NoteChapterSlotProps) {
  switch (entityType) {
    case "book":
      return <BookNoteChapterField bookId={bookId} control={control} errors={errors} />;
    case "series":
      return null;
    default:
      return assertNever(entityType);
  }
}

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
      <FormFieldLabel id={NOTE_FORM_FIELD_IDS.entityLabel} requirement="required">
        {t(`entityLabel.${entityType}`)}
      </FormFieldLabel>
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
  control,
  entityType,
  errors,
  pageMax,
  savedLocation,
}: NoteLocationSlotProps) {
  switch (entityType) {
    case "book":
      return <BookNotePageField control={control} errors={errors} pageMax={pageMax} />;
    case "series":
      return savedLocation === null ? null : (
        <SeriesNoteSavedLocationField control={control} location={savedLocation} />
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
