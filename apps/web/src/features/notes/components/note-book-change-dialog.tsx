"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import { DiscardChangesDialog } from "@/components/discard-changes-dialog";

import type { FilledNoteLocation } from "../model/note-location-draft";

import { NOTE_FORM_FIELD_IDS } from "./note-form-field-ids";

type NoteBookChangeDialogProps = {
  location: Nullable<FilledNoteLocation>;
  onConfirm: () => void;
  onKeep: () => void;
  open: boolean;
};

export function NoteBookChangeDialog({
  location,
  onConfirm,
  onKeep,
  open,
}: NoteBookChangeDialogProps) {
  const t = useTranslations("notes.form.bookChange");

  return (
    <DiscardChangesDialog
      cancelLabel={t("cancel")}
      confirmLabel={t("confirm")}
      description={location === null ? undefined : t(`description.${location}`)}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        focusBookField();
      }}
      onConfirm={onConfirm}
      onOpenChange={(next) => {
        if (!next) onKeep();
      }}
      open={open}
      title={t("title")}
    />
  );
}

function focusBookField() {
  const { entity, entityLabel } = NOTE_FORM_FIELD_IDS;
  document
    .querySelector<HTMLElement>(`#${entity}, [aria-labelledby="${entityLabel}"] button`)
    ?.focus();
}
