"use client";

import type { Nullable } from "@app/shared";

import { NOTE_INPUT_LIMITS } from "@app/shared";
import { useTranslations } from "next-intl";
import { Controller, useWatch } from "react-hook-form";

import type { SelectionCheck } from "@/lib/selection-check";

import { SelectionCheckStatus } from "@/components/selection-check-status";
import { FieldError } from "@/components/ui/field-error";
import { Label } from "@/components/ui/label";

import type { ConfirmedNoteCharacter } from "../hooks/use-note-book-context";
import type { NoteCharacterOption } from "../model/note-characters";
import type { NoteFormControl } from "../model/note-form-schema";

import { useUnavailableCharactersMessage } from "../hooks/use-unavailable-characters-message";
import { NoteCharacterPicker } from "./note-character-picker";
import { NOTE_FORM_FIELD_IDS } from "./note-form-field-ids";
import { NoteSelectedCharacters } from "./note-selected-characters";

export function NoteCharacterField({
  bookId,
  check,
  control,
  fixedCharacterId,
  onCharacterConfirmed,
  onRetryCheck,
}: {
  bookId: Nullable<string>;
  check: SelectionCheck;
  control: NoteFormControl;
  fixedCharacterId: Nullable<string>;
  onCharacterConfirmed: (character: ConfirmedNoteCharacter) => void;
  onRetryCheck: () => void;
}) {
  const t = useTranslations("notes.form.characters");
  const tForm = useTranslations("notes.form");
  const unavailableMessage = useUnavailableCharactersMessage();
  const isSettled = check.kind === "settled";
  const goneMessage = unavailableMessage(useWatch({ control, name: "characters" }));

  return (
    <div
      aria-describedby={
        goneMessage === null
          ? NOTE_FORM_FIELD_IDS.charactersHelp
          : `${NOTE_FORM_FIELD_IDS.charactersError} ${NOTE_FORM_FIELD_IDS.charactersHelp}`
      }
      aria-labelledby={NOTE_FORM_FIELD_IDS.charactersLabel}
      className="flex flex-col gap-2"
      role="group"
    >
      <Label className="flex-wrap" id={NOTE_FORM_FIELD_IDS.charactersLabel}>
        {t("label")}
        {fixedCharacterId === null ? (
          <>
            {" "}
            <span className="text-xs font-normal text-muted-foreground">{tForm("optional")}</span>
          </>
        ) : null}
      </Label>
      <Controller
        control={control}
        name="characters"
        render={({ field }) => {
          const selected = field.value;
          const shown = isSettled ? selected : selected.filter(({ id }) => id === fixedCharacterId);
          const selectedIds = new Set(selected.map(({ id }) => id));
          const isFull = selected.length >= NOTE_INPUT_LIMITS.charactersMax;
          const remove = (id: string) =>
            field.onChange(selected.filter((option) => option.id !== id));
          const toggle = (option: NoteCharacterOption) => {
            if (selectedIds.has(option.id)) {
              if (option.id !== fixedCharacterId) remove(option.id);
              return;
            }
            if (!isFull) field.onChange([...selected, option]);
          };

          return (
            <>
              <div className="flex min-w-0 flex-wrap items-center gap-1.5 rounded-lg border border-input bg-field p-1.5">
                {shown.length === 0 ? null : (
                  <NoteSelectedCharacters
                    fixedCharacterId={fixedCharacterId}
                    onRemove={remove}
                    selected={shown}
                  />
                )}
                <NoteCharacterPicker
                  bookId={bookId}
                  disabled={!isSettled}
                  onCharacterConfirmed={onCharacterConfirmed}
                  selection={{ isFull, selectedIds, toggle }}
                  triggerRef={field.ref}
                />
              </div>
              {isFull && isSettled ? (
                <p className="text-xs text-muted-foreground" role="status">
                  {t("limitReached", { max: NOTE_INPUT_LIMITS.charactersMax })}
                </p>
              ) : null}
            </>
          );
        }}
      />
      <FieldError
        error={{ message: goneMessage ?? undefined }}
        id={NOTE_FORM_FIELD_IDS.charactersError}
      />
      <SelectionCheckStatus check={check} onRetry={onRetryCheck} />
      <p className="text-xs text-muted-foreground" id={NOTE_FORM_FIELD_IDS.charactersHelp}>
        {bookId === null ? t("pickBookFirst") : t("help")}
      </p>
    </div>
  );
}
