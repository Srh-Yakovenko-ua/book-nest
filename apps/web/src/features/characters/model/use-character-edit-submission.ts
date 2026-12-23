"use client";

import type { CatalogLocale, CharacterDetailsView, Nullable } from "@app/shared";
import type { UseFormReturn } from "react-hook-form";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { useMountedRef } from "@/hooks/use-mounted-ref";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { applyMappedFieldErrors, HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";
import { captureFeedbackSession, isFeedbackSessionCurrent } from "@/lib/recovery-feedback";

import type { CharacterConflictGroup } from "./character-edit-conflict";
import type { CharacterEditScope, CharacterEditValues } from "./character-edit-form";

import { readFreshCharacter } from "../api/read-fresh-character";
import {
  useRefreshUpdatedBookCharacter,
  useUpdateBookCharacter,
} from "../api/use-update-book-character";
import { useRefreshUpdatedCharacter, useUpdateCharacter } from "../api/use-update-character";
import { characterPatchOf, findCharacterConflicts } from "./character-edit-conflict";
import { characterEditFieldPathOf } from "./character-edit-field-paths";
import {
  isPatchSettled,
  toBookPatch,
  toCharacterEditValues,
  toGlobalPatch,
} from "./character-edit-form";

export type CharacterEditConflict = SavedCharacter & {
  groups: readonly CharacterConflictGroup[];
};

type CharacterEditSubmissionOptions = {
  baseline: CharacterEditValues;
  bookId: Nullable<string>;
  characterId: string;
  form: UseFormReturn<CharacterEditValues>;
  locale: CatalogLocale;
  maskedFields: readonly string[];
};

type CharacterWrite = {
  refresh: () => void;
  write: () => Promise<CharacterDetailsView>;
};

type SavedCharacter = {
  character: CharacterDetailsView;
  fresh: CharacterEditValues;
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
  const mountedRef = useMountedRef();
  const updateCharacter = useUpdateCharacter();
  const updateBookCharacter = useUpdateBookCharacter();
  const refreshUpdatedCharacter = useRefreshUpdatedCharacter();
  const refreshUpdatedBookCharacter = useRefreshUpdatedBookCharacter();
  const outcome = useSubmissionOutcome();
  const isComparingRef = useRef(false);
  const [isComparing, setComparing] = useState(false);
  const [conflict, setConflict] = useState<Nullable<CharacterEditConflict>>(null);
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [hasLaterInput, setLaterInput] = useState(false);
  const scope: CharacterEditScope = bookId === null ? "global" : "book";

  function writeOf(values: CharacterEditValues): CharacterWrite {
    if (bookId === null) {
      const input = toGlobalPatch({
        baseline: baseline.global,
        current: values.global,
        maskedFields,
      });
      return {
        refresh: () => refreshUpdatedCharacter({ input }),
        write: () => updateCharacter.mutateAsync({ characterId, input }),
      };
    }
    const input = toBookPatch({ baseline: baseline.book, current: values.book, maskedFields });
    return {
      refresh: () => refreshUpdatedBookCharacter({ bookId, input }),
      write: () => updateBookCharacter.mutateAsync({ bookId, characterId, input }),
    };
  }

  async function readSaved(): Promise<Nullable<SavedCharacter>> {
    const character = await readFreshCharacter({ bookId, characterId });
    const isInContext =
      bookId === null || character.appearances.some((appearance) => appearance.bookId === bookId);
    if (!isInContext) return null;
    return {
      character,
      fresh: toCharacterEditValues({ bookId: bookId ?? undefined, character, locale }),
    };
  }

  async function readSavedBeforeWrite(): Promise<Nullable<SavedCharacter>> {
    const session = captureFeedbackSession();
    const isStillEditing = () => mountedRef.current && isFeedbackSessionCurrent(session);
    isComparingRef.current = true;
    setComparing(true);
    try {
      const saved = await readSaved();
      if (!isStillEditing()) return null;
      if (saved === null) setFormError(tFormErrors("gone"));
      return saved;
    } catch (error) {
      if (!isStillEditing()) return null;
      const isGone = isApiErrorStatus(error, HTTP_STATUS.notFound);
      setFormError(tFormErrors(isGone ? "gone" : "load"));
      return null;
    } finally {
      isComparingRef.current = false;
      if (mountedRef.current) setComparing(false);
    }
  }

  function explainRejection(error: unknown): Nullable<string> {
    if (isApiErrorStatus(error, HTTP_STATUS.notFound)) return tFormErrors("gone");
    const { isFullyHandled } = applyMappedFieldErrors({
      error,
      form,
      targetOf: ({ field }) => {
        const path = characterEditFieldPathOf({ field, scope });
        return path === null ? null : { message: tFormErrors("invalidValue"), path };
      },
    });
    return isFullyHandled ? null : tErrors("generic");
  }

  async function save({
    onSaved,
    values,
  }: {
    onSaved: (settled: { hasLaterInput: boolean }) => void;
    values: CharacterEditValues;
  }) {
    const patchFrom = (from: CharacterEditValues) =>
      characterPatchOf({ baseline: from, current: values, maskedFields, scope });
    const patch = patchFrom(baseline);
    const isSettledBy = ({ fresh }: SavedCharacter) =>
      isPatchSettled({ patch, remaining: patchFrom(fresh) });

    if (Object.keys(patch).length === 0) return;
    if (isComparingRef.current || outcome.isUnresolved || conflict !== null) return;
    setFormError(null);
    setLaterInput(false);

    const saved = await readSavedBeforeWrite();
    if (saved === null) return;

    const { refresh, write } = writeOf(values);
    if (isSettledBy(saved)) {
      refresh();
      toast.success(tToast("updated"));
      onSaved({ hasLaterInput: false });
      return;
    }

    const groups = findCharacterConflicts({
      baseline,
      current: values,
      fresh: saved.fresh,
      maskedFields,
      scope,
    });
    if (groups.length > 0) {
      setConflict({ ...saved, groups });
      return;
    }

    await outcome.submit({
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
      refreshVerified: refresh,
      verify: async () => {
        const reread = await readSaved();
        return reread !== null && isSettledBy(reread);
      },
      write,
    });
  }

  function settleConflict(group: CharacterConflictGroup) {
    setConflict((current) => {
      if (current === null) return null;
      const groups = current.groups.filter((other) => other !== group);
      return groups.length === 0 ? null : { ...current, groups };
    });
  }

  return {
    conflict,
    formError,
    hasLaterInput,
    isSaving: isComparing || outcome.isBusy,
    outcome,
    save,
    settleConflict,
  };
}
