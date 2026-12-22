"use client";

import type { Nullable } from "@app/shared";
import type { UseFormReturn } from "react-hook-form";

import { NOTE_INPUT_LIMITS } from "@app/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import type { FeedbackSession } from "@/lib/recovery-feedback";
import type { SelectionCheck } from "@/lib/selection-check";

import { characterKeys } from "@/features/characters/api/character-keys";
import { useReadSelectedBookCharacters } from "@/features/characters/api/use-selected-book-characters";
import { useMountedRef } from "@/hooks/use-mounted-ref";
import { captureFeedbackSession, isFeedbackSessionCurrent } from "@/lib/recovery-feedback";
import { settledSelection, UNCHANGED_SELECTION } from "@/lib/selection-check";

import type { NoteCharacterOption } from "../model/note-characters";
import type { NoteBookRef } from "../model/note-entity";
import type { NoteFormInput, NoteFormValues } from "../model/note-form-schema";
import type { FilledNoteLocation } from "../model/note-location-draft";

import {
  keepRosterCharacters,
  markUnavailableCharacters,
  noteCharacterOptionFromRoster,
} from "../model/note-characters";
import { filledNoteLocation } from "../model/note-location-draft";

export type ConfirmedNoteCharacter = {
  bookId: string;
  characterId: string;
  origin: "created" | "existing" | "linked";
  session: FeedbackSession;
};

type HeldBookChange = { entity: NoteBookRef; location: FilledNoteLocation };

type UseNoteBookContextArgs = {
  fixedCharacterId: Nullable<string>;
  form: UseFormReturn<NoteFormInput, unknown, NoteFormValues>;
};

export function useNoteBookContext({ fixedCharacterId, form }: UseNoteBookContextArgs) {
  const t = useTranslations("notes.form.characters");
  const { clearErrors, getValues, setValue } = form;
  const queryClient = useQueryClient();
  const readSelectedCharacters = useReadSelectedBookCharacters();
  const mountedRef = useMountedRef();
  const contextVersionRef = useRef(0);
  const [heldChange, setHeldChange] = useState<Nullable<HeldBookChange>>(null);
  const [isAskingToChange, setAskingToChange] = useState(false);
  const [characterCheck, setCharacterCheck] = useState<SelectionCheck>(UNCHANGED_SELECTION);
  const [isAttaching, setAttaching] = useState(false);

  function currentBookId(): Nullable<string> {
    const entity = getValues("entity");
    return entity?.type === "book" ? entity.book.id : null;
  }

  function writeBook(entity: NoteBookRef) {
    setValue("entity", entity, { shouldDirty: true, shouldTouch: true, shouldValidate: true });
  }

  function applyBookChange(entity: NoteBookRef) {
    writeBook(entity);
    setValue(
      "characters",
      getValues("characters").map((option) => ({ ...option, isUnavailable: false })),
    );
    setValue("chapter", "", { shouldDirty: true });
    setValue("page", null, { shouldDirty: true });
    clearErrors(["chapter", "page"]);
    void revalidateCharacters();
  }

  function requestBookChange(entity: NoteBookRef) {
    const bookId = currentBookId();
    if (bookId === null || bookId === entity.book.id) {
      writeBook(entity);
      return;
    }
    const location = filledNoteLocation(getValues());
    if (location === null) {
      applyBookChange(entity);
      return;
    }
    setHeldChange({ entity, location });
    setAskingToChange(true);
  }

  async function revalidateCharacters() {
    const bookId = currentBookId();
    const selected = getValues("characters");
    const characterIds = selected.map(({ id }) => id).filter((id) => id !== fixedCharacterId);
    contextVersionRef.current += 1;
    const version = contextVersionRef.current;
    if (bookId === null || characterIds.length === 0) {
      setCharacterCheck(UNCHANGED_SELECTION);
      return;
    }
    const session = captureFeedbackSession();
    const isCurrent = () =>
      version === contextVersionRef.current && isFeedbackSessionCurrent(session);
    setCharacterCheck({ kind: "checking" });
    try {
      const roster = await readSelectedCharacters({ bookId, characterIds });
      if (!isCurrent()) return;
      const kept = keepRosterCharacters({
        fixedCharacterId,
        roster: roster.map(noteCharacterOptionFromRoster),
        selected,
      });
      setValue("characters", kept, { shouldDirty: true });
      setCharacterCheck(
        settledSelection({ droppedCount: selected.length - kept.length, keptCount: kept.length }),
      );
    } catch {
      if (isCurrent()) setCharacterCheck({ kind: "failed" });
    }
  }

  async function recheckCharacters({
    bookId,
    characterIds: checkedIds,
  }: {
    bookId: string;
    characterIds: readonly string[];
  }): Promise<readonly NoteCharacterOption[]> {
    if (bookId !== currentBookId()) return [];
    const version = contextVersionRef.current;
    const session = captureFeedbackSession();
    try {
      const roster = await readSelectedCharacters({ bookId, characterIds: checkedIds });
      if (version !== contextVersionRef.current || !isFeedbackSessionCurrent(session)) return [];
      void queryClient.invalidateQueries({ queryKey: characterKeys.bookRosterScope(bookId) });
      const marked = markUnavailableCharacters({
        checkedIds,
        roster: roster.map(noteCharacterOptionFromRoster),
        selected: getValues("characters"),
      });
      setValue("characters", marked);
      return marked;
    } catch {
      return [];
    }
  }

  async function readCharacter({
    bookId,
    characterId,
  }: Pick<ConfirmedNoteCharacter, "bookId" | "characterId">): Promise<
    Nullable<NoteCharacterOption>
  > {
    try {
      const roster = await readSelectedCharacters({ bookId, characterIds: [characterId] });
      const item = roster.find((candidate) => candidate.characterId === characterId);
      return item === undefined ? null : noteCharacterOptionFromRoster(item);
    } catch {
      return null;
    }
  }

  async function attachCharacter({ bookId, characterId, origin, session }: ConfirmedNoteCharacter) {
    const version = contextVersionRef.current;
    setAttaching(true);
    const option = await readCharacter({ bookId, characterId });
    setAttaching(false);
    if (!isFeedbackSessionCurrent(session)) return;
    const isSameDraft =
      mountedRef.current && version === contextVersionRef.current && currentBookId() === bookId;
    const selected = getValues("characters");
    if (isSameDraft && selected.some(({ id }) => id === characterId)) return;
    if (option === null || !isSameDraft || selected.length >= NOTE_INPUT_LIMITS.charactersMax) {
      toast.info(t("notAttached"));
      return;
    }
    setValue("characters", [...selected, option], { shouldDirty: true });
    if (origin !== "existing") toast.success(t(origin));
  }

  return {
    attachCharacter,
    bookChangeGuard: {
      location: heldChange?.location ?? null,
      onConfirm: () => {
        if (heldChange !== null) applyBookChange(heldChange.entity);
        setAskingToChange(false);
      },
      onKeep: () => setAskingToChange(false),
      open: isAskingToChange,
    },
    characterCheck,
    isUnsettled: isAttaching || characterCheck.kind !== "settled",
    recheckCharacters,
    requestBookChange,
    retryCharacterCheck: () => void revalidateCharacters(),
  };
}
