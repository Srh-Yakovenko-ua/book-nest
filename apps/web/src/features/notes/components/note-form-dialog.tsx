"use client";

import type { NoteBookPreview, NoteEntityType, NoteView, Nullable } from "@app/shared";
import type { FormEvent, RefObject } from "react";

import { NOTE_ERROR_CODES, NOTE_INPUT_LIMITS } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { DiscardChangesDialog } from "@/components/discard-changes-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  UnknownOutcomeNotice,
  type UnknownOutcomeState,
} from "@/components/unknown-outcome-notice";
import { bookKeys } from "@/features/books/api/book-keys";
import { useBookPagesCount } from "@/features/books/api/use-book";
import { seriesKeys } from "@/features/series/api/series-keys";
import { useCloseGuard } from "@/hooks/use-close-guard";
import { useMountedRef } from "@/hooks/use-mounted-ref";
import { classifyMutationError } from "@/lib/api-errors";
import { assertNever } from "@/lib/assert-never";
import { bookPageCeiling } from "@/lib/book-page-ceiling";
import { keepFocusInDialogWhileDisabled } from "@/lib/dialog-initial-focus";
import { ApiError } from "@/lib/http-client";
import {
  captureFeedbackSession,
  isFeedbackSessionCurrent,
  linkSavedToast,
  showUnknownOutcome,
} from "@/lib/recovery-feedback";

import type { NoteCharacterOption } from "../model/note-characters";
import type { NoteEntityRef } from "../model/note-entity";
import type {
  NoteCreateRequest,
  NoteFormInput,
  NoteFormMessages,
  NoteFormValues,
} from "../model/note-form-schema";

import { useCheckCreatedNote } from "../api/use-check-created-note";
import { useCreateNote } from "../api/use-create-note";
import { useUpdateNote } from "../api/use-update-note";
import { useNoteBookContext } from "../hooks/use-note-book-context";
import { useUnavailableCharactersMessage } from "../hooks/use-unavailable-characters-message";
import { noteEntityId } from "../model/note-entity";
import {
  buildNoteFormSchema,
  noteCreateRequest,
  noteFormDefaults,
  noteUpdateInput,
} from "../model/note-form-schema";
import { NoteBookChangeDialog } from "./note-book-change-dialog";
import { NoteCharacterField } from "./note-character-field";
import { NOTE_FORM_FIELD_IDS } from "./note-form-field-ids";
import {
  NoteCategoryFields,
  NoteFlagFields,
  NoteTextField,
  NoteTitleField,
} from "./note-form-fields";
import { NoteEntitySlot, NoteLocationSlot } from "./note-form-slots";

export type NoteCharacterPick = {
  books: readonly NoteBookPreview[];
  character: NoteCharacterOption;
};

export type NoteFormEditContext = {
  characterId: string;
  onLeave: () => void;
};

export type NoteFormTarget =
  | { character?: NoteCharacterOption; entity: NoteEntityRef; mode: "preselected" }
  | { character?: NoteCharacterPick; entityType: NoteEntityType; mode: "pick" }
  | { context?: NoteFormEditContext; entity: NoteEntityRef; mode: "edit"; note: NoteView };

type NoteFormDialogProps = {
  fallbackFocusRef?: RefObject<Nullable<HTMLElement>>;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  returnFocusRef?: RefObject<Nullable<HTMLElement>>;
  target: NoteFormTarget;
};

type UnconfirmedSave =
  { isReviewed: boolean; kind: "create"; request: NoteCreateRequest } | { kind: "update" };

export function NoteFormDialog({
  fallbackFocusRef,
  onOpenChange,
  open,
  returnFocusRef,
  target,
}: NoteFormDialogProps) {
  const t = useTranslations("notes.form");
  const tCommon = useTranslations("common");
  const createNote = useCreateNote();
  const updateNote = useUpdateNote({ refresh: "background" });
  const [isDraftDirty, setDraftDirty] = useState(false);
  const isEdit = target.mode === "edit";
  const isSaving = createNote.isPending || updateNote.isPending;
  const contentRef = useRef<HTMLDivElement>(null);
  const leavesContextOnCloseRef = useRef(false);
  const firstFieldId = firstFieldIdOf(target);

  function focusFirstField() {
    contentRef.current?.querySelector<HTMLElement>(`#${firstFieldId}`)?.focus();
  }

  function returnFocusAfterClose(event: Event) {
    const leavesContext = leavesContextOnCloseRef.current;
    leavesContextOnCloseRef.current = false;
    const editContext = target.mode === "edit" ? target.context : undefined;
    if (leavesContext && editContext !== undefined) {
      event.preventDefault();
      editContext.onLeave();
      return;
    }
    const opener = returnFocusRef?.current;
    const focusTarget = opener?.isConnected ? opener : fallbackFocusRef?.current;
    if (!focusTarget?.isConnected) return;
    event.preventDefault();
    focusTarget.focus();
  }

  const guard = useCloseGuard({
    focusFallback: focusFirstField,
    isDirty: isDraftDirty,
    isOpen: open,
    isPending: isSaving,
    onClose: () => onOpenChange(false),
  });

  return (
    <>
      <Dialog
        onOpenChange={(next) => {
          if (!next) guard.requestClose();
        }}
        open={open}
      >
        <DialogContent
          className="max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)] overflow-hidden sm:max-w-2xl"
          closeLabel={tCommon("close")}
          onCloseAutoFocus={returnFocusAfterClose}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            keepFocusInDialogWhileDisabled(event);
            focusFirstField();
          }}
          ref={contentRef}
        >
          <DialogHeader>
            <DialogTitle>{isEdit ? t("editTitle") : t("createTitle")}</DialogTitle>
            <DialogDescription>
              {isEdit ? t("editDescription") : t("createDescription")}
            </DialogDescription>
          </DialogHeader>
          <NoteForm
            createNote={createNote}
            onCancel={guard.requestClose}
            onDirtyChange={setDraftDirty}
            onDone={() => onOpenChange(false)}
            onLeavesContextChange={(leavesContext) => {
              leavesContextOnCloseRef.current = leavesContext;
            }}
            target={target}
            updateNote={updateNote}
          />
        </DialogContent>
      </Dialog>

      <DiscardChangesDialog {...guard.discardDialog} />
    </>
  );
}

function firstFieldIdOf(target: NoteFormTarget): string {
  if (isEntitySelectable(target)) return NOTE_FORM_FIELD_IDS.entity;
  return fixedCharacterOf(target) === undefined
    ? NOTE_FORM_FIELD_IDS.title
    : NOTE_FORM_FIELD_IDS.text;
}

function fixedCharacterOf(target: NoteFormTarget): NoteCharacterOption | undefined {
  switch (target.mode) {
    case "edit":
      return undefined;
    case "pick":
      return target.character?.character;
    case "preselected":
      return target.character;
    default:
      return assertNever(target);
  }
}

function initialEntityOf(target: NoteFormTarget): Nullable<NoteEntityRef> {
  if (target.mode !== "pick") return target.entity;
  const [onlyBook, ...otherBooks] = target.character?.books ?? [];
  return onlyBook !== undefined && otherBooks.length === 0
    ? { book: onlyBook, type: "book" }
    : null;
}

function isEntitySelectable(target: NoteFormTarget): boolean {
  return target.mode === "pick" && initialEntityOf(target) === null;
}

function leavesCharacterContext({
  characterId,
  note,
  values,
}: {
  characterId: string;
  note: NoteView;
  values: NoteFormValues;
}): boolean {
  const wasLinked = note.characters.some((character) => character.characterId === characterId);
  return wasLinked && !values.characters.some(({ id }) => id === characterId);
}

function NoteForm({
  createNote,
  onCancel,
  onDirtyChange,
  onDone,
  onLeavesContextChange,
  target,
  updateNote,
}: {
  createNote: ReturnType<typeof useCreateNote>;
  onCancel: () => void;
  onDirtyChange: (isDirty: boolean) => void;
  onDone: () => void;
  onLeavesContextChange: (leavesContext: boolean) => void;
  target: NoteFormTarget;
  updateNote: ReturnType<typeof useUpdateNote>;
}) {
  const t = useTranslations("notes.form");
  const tErrors = useTranslations("notes.errors");
  const tToast = useTranslations("notes.toast");
  const tOutcome = useTranslations("common.outcome");
  const tFilters = useTranslations("common.filters");
  const mountedRef = useMountedRef();
  const queryClient = useQueryClient();
  const unavailableMessage = useUnavailableCharactersMessage();
  const createdCheck = useCheckCreatedNote();
  const [unconfirmed, setUnconfirmed] = useState<Nullable<UnconfirmedSave>>(null);
  const isRepeatUnsafe =
    unconfirmed?.kind === "create" && !(unconfirmed.isReviewed && createdCheck.isSuccess);

  const note = target.mode === "edit" ? target.note : undefined;
  const entityType = target.mode === "pick" ? target.entityType : target.entity.type;
  const fixedCharacter = fixedCharacterOf(target);
  const initialEntity = initialEntityOf(target);

  const form = useForm<NoteFormInput, unknown, NoteFormValues>({
    defaultValues: noteFormDefaults({ character: fixedCharacter, entity: initialEntity, note }),
    mode: "onChange",
    resolver: (values, context, options) =>
      zodResolver(buildNoteFormSchema(messages, pageCeiling))(values, context, options),
  });
  const {
    control,
    formState: { errors, isDirty, isSubmitting },
    getFieldState,
    getValues,
    handleSubmit,
    register,
    setError,
    trigger,
  } = form;
  const bookContext = useNoteBookContext({ fixedCharacterId: fixedCharacter?.id ?? null, form });

  const selectedEntity = useWatch({ control, name: "entity" });
  const selectedBookId = selectedEntity?.type === "book" ? selectedEntity.book.id : null;
  const pagesCount = useBookPagesCount(selectedBookId);
  const pageCeiling = bookPageCeiling({ pagesCount, technicalMax: NOTE_INPUT_LIMITS.pageMax });
  const messages: NoteFormMessages = {
    chapterTooLong: tErrors("chapterTooLong"),
    charactersTooMany: tErrors("charactersTooMany", { max: NOTE_INPUT_LIMITS.charactersMax }),
    customCategoryTooLong: tErrors("customCategoryTooLong", {
      max: NOTE_INPUT_LIMITS.customCategoryMax,
    }),
    entityRequired: tErrors(`entityRequired.${entityType}`),
    pageExceedsBook: tErrors("pageExceedsBook", { max: pageCeiling.max }),
    pageNotPositive: tErrors("pageNotPositive"),
    textEmpty: tErrors("textEmpty"),
    textTooLong: tErrors("textTooLong", { max: NOTE_INPUT_LIMITS.textMax }),
    titleTooLong: tErrors("titleTooLong", { max: NOTE_INPUT_LIMITS.titleMax }),
  };

  useEffect(() => {
    if (!getFieldState("page").isTouched && getValues("page") === null) return;
    void trigger("page");
  }, [getFieldState, getValues, pageCeiling.max, trigger]);

  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  function unconfirmedNotice(): Nullable<UnknownOutcomeState> {
    if (unconfirmed === null) return null;
    if (createdCheck.isPending) return { kind: "checking" };
    return {
      hasCheckFailed: createdCheck.isError,
      kind: "unresolved",
      onCheck: unconfirmed.kind === "create" ? () => reviewCreate(unconfirmed.request) : null,
    };
  }

  function reviewCreate(request: NoteCreateRequest) {
    setUnconfirmed({ isReviewed: true, kind: "create", request });
    createdCheck.mutate(request);
  }

  function settleUnknownSave(request: NoteCreateRequest) {
    if (note !== undefined) {
      setUnconfirmed({ kind: "update" });
      return;
    }
    setUnconfirmed({ isReviewed: false, kind: "create", request });
    createdCheck.mutate(request);
  }

  async function explainRejection(
    error: unknown,
    { characters, entity }: NoteFormValues,
  ): Promise<Nullable<string>> {
    if (!(error instanceof ApiError) || entity === null) return null;
    switch (error.code) {
      case NOTE_ERROR_CODES.bookNotFound:
      case NOTE_ERROR_CODES.seriesNotFound:
        return reportGoneEntity(entity);
      case NOTE_ERROR_CODES.characterUnavailable:
        return unavailableMessage(
          await bookContext.recheckCharacters({
            bookId: noteEntityId(entity),
            characterIds: characters.map(({ id }) => id),
          }),
        );
      default:
        return null;
    }
  }

  function reportGoneEntity(entity: NoteEntityRef): Nullable<string> {
    void queryClient.invalidateQueries({
      queryKey: entity.type === "book" ? bookKeys.lists : seriesKeys.pickerScope(),
    });
    const current = getValues("entity");
    if (current === null || noteEntityId(current) !== noteEntityId(entity)) return null;
    const message = tErrors(`entityGone.${entity.type}`);
    setError("entity", { message });
    return message;
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (bookContext.isUnsettled) {
      event.preventDefault();
      return;
    }
    void handleSubmit(saveNote)(event);
  }

  async function saveNote(values: NoteFormValues) {
    if (isRepeatUnsafe) return;
    const session = captureFeedbackSession();
    const request = noteCreateRequest(values);
    setUnconfirmed(null);
    createdCheck.reset();
    try {
      if (note === undefined) {
        const created = await createNote.mutateAsync(request);
        if (!isFeedbackSessionCurrent(session)) return;
        linkSavedToast({ toastId: toast.success(tToast("created")), write: created });
        onDone();
        return;
      }
      const context = target.mode === "edit" ? target.context : undefined;
      const leavesContext =
        context !== undefined &&
        leavesCharacterContext({ characterId: context.characterId, note, values });
      onLeavesContextChange(leavesContext);
      const updated = await updateNote.mutateAsync({
        input: noteUpdateInput(note, values),
        noteId: note.id,
      });
      linkSavedToast({
        toastId: toast.success(tToast(leavesContext ? "updatedDetached" : "updated")),
        write: updated,
      });
      onDone();
    } catch (error) {
      onLeavesContextChange(false);
      if (!isFeedbackSessionCurrent(session)) return;
      if (classifyMutationError(error).kind === "unknown") {
        if (mountedRef.current) {
          settleUnknownSave(request);
          return;
        }
        showUnknownOutcome({
          description: tOutcome("unresolved"),
          session,
          title: tOutcome("unknownTitle"),
        });
        return;
      }
      const explanation = await explainRejection(error, values);
      if (!isFeedbackSessionCurrent(session)) return;
      toast.error(explanation ?? tToast(note === undefined ? "createError" : "updateError"));
    }
  }

  return (
    <form className="flex min-h-0 flex-col gap-4" noValidate onSubmit={onSubmit}>
      <div className="-mx-1 flex min-h-0 flex-col gap-3.5 overflow-y-auto px-1 py-0.5">
        <NoteEntitySlot
          bookChoices={target.mode === "pick" ? (target.character?.books ?? null) : null}
          control={control}
          entityType={entityType}
          errors={errors}
          linkedEntity={isEntitySelectable(target) ? null : initialEntity}
          onBookRequest={bookContext.requestBookChange}
        />
        {entityType === "book" ? (
          <NoteCharacterField
            bookId={selectedBookId}
            check={bookContext.characterCheck}
            control={control}
            fixedCharacterId={fixedCharacter?.id ?? null}
            key={selectedBookId ?? "none"}
            onCharacterConfirmed={(character) => void bookContext.attachCharacter(character)}
            onRetryCheck={bookContext.retryCharacterCheck}
          />
        ) : null}
        <NoteTitleField errors={errors} register={register} />
        <NoteTextField control={control} errors={errors} register={register} />
        <NoteFlagFields control={control} group="spoiler" />
        <NoteCategoryFields control={control} errors={errors} register={register} />
        <NoteLocationSlot
          bookId={selectedBookId}
          control={control}
          entityType={entityType}
          errors={errors}
          note={note}
          pageMax={pageCeiling.max}
        />
        <NoteFlagFields control={control} group="preferences" />
      </div>

      <UnknownOutcomeNotice state={unconfirmedNotice()}>
        {createdCheck.data === undefined ? null : (
          <SameTextNotes emptyLabel={tFilters("noResults")} notes={createdCheck.data} />
        )}
      </UnknownOutcomeNotice>

      <DialogFooter className="shrink-0">
        <Button disabled={isSubmitting} onClick={onCancel} type="button" variant="secondary">
          {t("cancel")}
        </Button>
        <Button
          disabled={isSubmitting || isRepeatUnsafe || bookContext.isUnsettled}
          loading={isSubmitting}
          type="submit"
        >
          {note === undefined ? t("submitCreate") : t("submitEdit")}
        </Button>
      </DialogFooter>

      <NoteBookChangeDialog {...bookContext.bookChangeGuard} />
    </form>
  );
}

function SameTextNotes({ emptyLabel, notes }: { emptyLabel: string; notes: readonly NoteView[] }) {
  if (notes.length === 0) return <p className="text-muted-foreground">{emptyLabel}</p>;

  return (
    <ul className="flex w-full flex-col gap-1">
      {notes.map((note) => (
        <li className="line-clamp-2 break-words" key={note.id}>
          {note.title ?? note.text}
        </li>
      ))}
    </ul>
  );
}
