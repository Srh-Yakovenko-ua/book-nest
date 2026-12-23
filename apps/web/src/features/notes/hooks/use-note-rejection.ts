"use client";

import type { Nullable } from "@app/shared";

import { NOTE_ERROR_CODES } from "@app/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import { bookKeys } from "@/features/books/api/book-keys";
import { seriesKeys } from "@/features/series/api/series-keys";
import { applyMappedFieldErrors } from "@/lib/api-errors";
import { ApiError } from "@/lib/http-client";

import type { NoteEntityRef } from "../model/note-entity";
import type { NoteFormValues } from "../model/note-form-schema";
import type { useNoteBookContext } from "./use-note-book-context";
import type { NoteFormApi } from "./use-note-form";

import { noteEntityId } from "../model/note-entity";
import { useUnavailableCharactersMessage } from "./use-unavailable-characters-message";

export type NoteDraft = {
  form: NoteFormApi;
  recheckCharacters: ReturnType<typeof useNoteBookContext>["recheckCharacters"];
  refocusInvalid: () => void;
};

const SERVER_CHECKED_FIELDS = ["chapter", "customCategory", "page", "text", "title"] as const;

export function useNoteRejection() {
  const tErrors = useTranslations("notes.errors");
  const tFormErrors = useTranslations("common.form.errors");
  const queryClient = useQueryClient();
  const unavailableMessage = useUnavailableCharactersMessage();

  function reportGoneEntity({ entity, form }: { entity: NoteEntityRef; form: NoteFormApi }) {
    void queryClient.invalidateQueries({
      queryKey: entity.type === "book" ? bookKeys.lists : seriesKeys.pickerScope(),
    });
    form.setError("entity", { message: tErrors(`entityGone.${entity.type}`), type: "server" });
  }

  return async function explainRejection({
    draft,
    error,
    fallback,
    values,
  }: {
    draft: NoteDraft;
    error: unknown;
    fallback: string;
    values: NoteFormValues;
  }): Promise<Nullable<string>> {
    const { characters, entity } = values;
    if (!(error instanceof ApiError) || entity === null) return fallback;
    switch (error.code) {
      case NOTE_ERROR_CODES.bookNotFound:
      case NOTE_ERROR_CODES.seriesNotFound:
        reportGoneEntity({ entity, form: draft.form });
        return null;
      case NOTE_ERROR_CODES.characterUnavailable: {
        const checked = await draft.recheckCharacters({
          bookId: noteEntityId(entity),
          characterIds: characters.map(({ id }) => id),
        });
        if (unavailableMessage(checked) === null) return fallback;
        draft.refocusInvalid();
        return null;
      }
      case NOTE_ERROR_CODES.noteNotFound:
        return tFormErrors("gone");
      default: {
        const { isFullyHandled } = applyMappedFieldErrors({
          error,
          form: draft.form,
          targetOf: ({ field }) => {
            const path = SERVER_CHECKED_FIELDS.find((name) => name === field);
            return path === undefined ? null : { message: tFormErrors("invalidValue"), path };
          },
        });
        return isFullyHandled ? null : fallback;
      }
    }
  };
}
