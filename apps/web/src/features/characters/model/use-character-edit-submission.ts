"use client";

import type { CatalogLocale, CharacterDetailsView, Nullable } from "@app/shared";
import type { UseFormReturn } from "react-hook-form";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { applyMappedFieldErrors, HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";

import type { CharacterEditValues } from "./character-edit-form";

import { useConfirmCharacterUpdate } from "../api/use-confirm-character-update";
import { useUpdateBookCharacter } from "../api/use-update-book-character";
import { useUpdateCharacter } from "../api/use-update-character";
import { characterEditFieldPathOf } from "./character-edit-field-paths";
import {
  isPatchSettled,
  toBookPatch,
  toCharacterEditValues,
  toGlobalPatch,
} from "./character-edit-form";

type CharacterEditSubmission = {
  patch: object;
  verify: () => Promise<boolean>;
  write: () => Promise<CharacterDetailsView>;
};

type CharacterEditSubmissionOptions = {
  baseline: CharacterEditValues;
  bookId: Nullable<string>;
  characterId: string;
  form: UseFormReturn<CharacterEditValues>;
  locale: CatalogLocale;
  maskedFields: readonly string[];
};

export function useCharacterEditSubmission({
  baseline,
  bookId,
  characterId,
  form,
  locale,
  maskedFields,
}: CharacterEditSubmissionOptions) {
  const tErrors = useTranslations("characters.form.errors");
  const tFormErrors = useTranslations("common.form.errors");
  const tToast = useTranslations("characters.toast");
  const updateCharacter = useUpdateCharacter();
  const updateBookCharacter = useUpdateBookCharacter();
  const { confirmBookUpdate, confirmGlobalUpdate } = useConfirmCharacterUpdate();
  const outcome = useSubmissionOutcome();
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [hasLaterInput, setLaterInput] = useState(false);

  function bookSubmission(
    contextBookId: string,
    values: CharacterEditValues,
  ): CharacterEditSubmission {
    const patchFrom = (from: CharacterEditValues) =>
      toBookPatch({ baseline: from.book, current: values.book, maskedFields });
    const patch = patchFrom(baseline);
    return {
      patch,
      verify: () =>
        confirmBookUpdate({
          bookId: contextBookId,
          characterId,
          input: patch,
          isSaved: (character) =>
            isPatchSettled({
              patch,
              remaining: patchFrom(
                toCharacterEditValues({ bookId: contextBookId, character, locale }),
              ),
            }),
        }),
      write: () =>
        updateBookCharacter.mutateAsync({ bookId: contextBookId, characterId, input: patch }),
    };
  }

  function globalSubmission(values: CharacterEditValues): CharacterEditSubmission {
    const patchFrom = (from: CharacterEditValues) =>
      toGlobalPatch({ baseline: from.global, current: values.global, maskedFields });
    const patch = patchFrom(baseline);
    return {
      patch,
      verify: () =>
        confirmGlobalUpdate({
          characterId,
          input: patch,
          isSaved: (character) =>
            isPatchSettled({
              patch,
              remaining: patchFrom(toCharacterEditValues({ bookId: undefined, character, locale })),
            }),
        }),
      write: () => updateCharacter.mutateAsync({ characterId, input: patch }),
    };
  }

  function explainRejection(error: unknown): Nullable<string> {
    if (isApiErrorStatus(error, HTTP_STATUS.notFound)) return tFormErrors("gone");
    const { isFullyHandled } = applyMappedFieldErrors({
      error,
      form,
      targetOf: ({ field }) => {
        const path = characterEditFieldPathOf({
          field,
          scope: bookId === null ? "global" : "book",
        });
        return path === null ? null : { message: tFormErrors("invalidValue"), path };
      },
    });
    return isFullyHandled ? null : tErrors("generic");
  }

  function save({
    onSaved,
    values,
  }: {
    onSaved: (settled: { hasLaterInput: boolean }) => void;
    values: CharacterEditValues;
  }) {
    const { patch, verify, write } =
      bookId === null ? globalSubmission(values) : bookSubmission(bookId, values);
    if (Object.keys(patch).length === 0) return;
    setFormError(null);
    setLaterInput(false);
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) setFormError(explainRejection(error));
        else toast.error(tErrors("generic"));
      },
      onSaved: (settled) => {
        toast.success(tToast("updated"));
        if (!settled.isMounted) return;
        setLaterInput(settled.hasLaterInput);
        onSaved({ hasLaterInput: settled.hasLaterInput });
      },
      readInput: () => form.getValues(),
      verify,
      write,
    });
  }

  return { formError, hasLaterInput, outcome, save };
}
