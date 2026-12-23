"use client";

import type { NoteView, Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import type { FormDialogControls } from "@/hooks/use-form-dialog";

import { FormBanner } from "@/components/form-banner";
import { FormDialogFrame } from "@/components/form-dialog-frame";
import {
  UnknownOutcomeNotice,
  type UnknownOutcomeState,
} from "@/components/unknown-outcome-notice";
import { useFormDialog } from "@/hooks/use-form-dialog";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { linkSavedToast } from "@/lib/recovery-feedback";

import type { NoteDraft } from "../hooks/use-note-rejection";
import type { NoteFormInput, NoteFormValues } from "../model/note-form-schema";
import type { NoteFormTarget } from "../model/note-form-target";

import { applyUpdatedNote, cachedBookNoteCharacterIds } from "../api/note-mutation-effects";
import { readEntityNotes } from "../api/read-entity-notes";
import { useCheckCreatedNote } from "../api/use-check-created-note";
import { useCreateNote } from "../api/use-create-note";
import { useUpdateNote } from "../api/use-update-note";
import { useNoteRejection } from "../hooks/use-note-rejection";
import {
  isNotePatchSaved,
  noteCreateRequest,
  noteFormDefaults,
  noteFormPatch,
} from "../model/note-form-schema";
import {
  fixedCharacterOf,
  initialEntityOf,
  leavesCharacterContext,
} from "../model/note-form-target";
import { NoteForm } from "./note-form";

type CreateNoteTarget = Exclude<NoteFormTarget, { mode: "edit" }>;

type EditNoteTarget = Extract<NoteFormTarget, { mode: "edit" }>;

type NoteFormDialogProps = {
  fallbackFocusRef?: RefObject<Nullable<HTMLElement>>;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  returnFocusRef?: RefObject<Nullable<HTMLElement>>;
  target: NoteFormTarget;
};

export function NoteFormDialog({
  fallbackFocusRef,
  onOpenChange,
  open,
  returnFocusRef,
  target,
}: NoteFormDialogProps) {
  const t = useTranslations("notes.form");
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });
  const leavesContextOnCloseRef = useRef(false);
  const isEdit = target.mode === "edit";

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

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={isEdit ? t("editDescription") : t("createDescription")}
      onCloseAutoFocus={returnFocusAfterClose}
      size="long"
      title={isEdit ? t("editTitle") : t("createTitle")}
    >
      {target.mode === "edit" ? (
        <EditNoteForm
          {...dialog.form}
          onLeavesContextChange={(leavesContext) => {
            leavesContextOnCloseRef.current = leavesContext;
          }}
          target={target}
        />
      ) : (
        <CreateNoteForm {...dialog.form} target={target} />
      )}
    </FormDialogFrame>
  );
}

function CreateNoteForm({
  onCancel,
  onDone,
  onDraftChange,
  target,
}: FormDialogControls & { target: CreateNoteTarget }) {
  const t = useTranslations("notes.form");
  const tToast = useTranslations("notes.toast");
  const tFilters = useTranslations("common.filters");
  const createNote = useCreateNote();
  const createdCheck = useCheckCreatedNote();
  const outcome = useSubmissionOutcome();
  const explainRejection = useNoteRejection();
  const [baseline] = useState<NoteFormInput>(() =>
    noteFormDefaults({ character: fixedCharacterOf(target), entity: initialEntityOf(target) }),
  );
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [isReviewed, setReviewed] = useState(false);
  const isRepeatBlocked = outcome.isUnresolved && !(isReviewed && createdCheck.isSuccess);

  function create(values: NoteFormValues, draft: NoteDraft) {
    if (isRepeatBlocked) return;
    const request = noteCreateRequest(values);
    setFormError(null);
    setReviewed(false);
    void outcome.submit({
      allowsRepeat: true,
      onRejected: ({ error, isMounted }) => {
        const fallback = tToast("createError");
        if (!isMounted) {
          toast.error(fallback);
          return;
        }
        void explainRejection({ draft, error, fallback, values }).then(setFormError);
      },
      onSaved: ({ isMounted, result }) => {
        linkSavedToast({ toastId: toast.success(tToast("created")), write: result });
        if (isMounted) onDone();
      },
      refreshVerified: null,
      verify: async () => {
        await createdCheck.mutateAsync(request);
        return false;
      },
      write: () => createNote.mutateAsync(request),
    });
  }

  function reviewableNotice(): Nullable<UnknownOutcomeState> {
    const { notice } = outcome;
    if (notice?.kind !== "unresolved" || notice.onCheck === null) return notice;
    const { onCheck } = notice;
    return {
      ...notice,
      onCheck: () => {
        setReviewed(true);
        onCheck();
      },
    };
  }

  return (
    <NoteForm
      baseline={baseline}
      isRepeatBlocked={isRepeatBlocked}
      onCancel={onCancel}
      onDraftChange={onDraftChange}
      onSubmit={create}
      outcome={outcome}
      submitLabel={t("submitCreate")}
      target={target}
    >
      {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
      <UnknownOutcomeNotice state={reviewableNotice()}>
        {createdCheck.data === undefined ? null : (
          <SameTextNotes emptyLabel={tFilters("noResults")} notes={createdCheck.data} />
        )}
      </UnknownOutcomeNotice>
    </NoteForm>
  );
}

function EditNoteForm({
  onCancel,
  onDone,
  onDraftChange,
  onLeavesContextChange,
  target,
}: FormDialogControls & {
  onLeavesContextChange: (leavesContext: boolean) => void;
  target: EditNoteTarget;
}) {
  const tForm = useTranslations("common.form");
  const tToast = useTranslations("notes.toast");
  const queryClient = useQueryClient();
  const updateNote = useUpdateNote({ refresh: "background" });
  const outcome = useSubmissionOutcome();
  const explainRejection = useNoteRejection();
  const [opened] = useState(target);
  const [baseline, setBaseline] = useState<NoteFormInput>(() =>
    noteFormDefaults({ character: undefined, entity: opened.entity, note: opened.note }),
  );
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [isLaterInputLeft, setLaterInputLeft] = useState(false);
  const { context, entity, note } = opened;

  function save(values: NoteFormValues, draft: NoteDraft) {
    if (outcome.isUnresolved) return;
    const patch = noteFormPatch({ baseline, current: values, entityType: entity.type });
    if (patch === null) return;
    const leavesContext =
      context !== undefined &&
      leavesCharacterContext({
        after: values.characters,
        characterId: context.characterId,
        note,
      });
    setFormError(null);
    setLaterInputLeft(false);
    const previousCharacterIds = cachedBookNoteCharacterIds(queryClient, { noteId: note.id });
    let confirmed: Nullable<NoteView> = null;
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        const fallback = tToast("updateError");
        if (!isMounted) {
          toast.error(fallback);
          return;
        }
        void explainRejection({ draft, error, fallback, values }).then(setFormError);
      },
      onSaved: ({ hasLaterInput, isMounted, result }) => {
        const toastId = toast.success(tToast(leavesContext ? "updatedDetached" : "updated"));
        linkSavedToast({ toastId, write: result });
        onLeavesContextChange(leavesContext);
        if (!isMounted) return;
        if (hasLaterInput) {
          setBaseline(values);
          setLaterInputLeft(true);
          return;
        }
        onDone();
      },
      readInput: () => draft.form.getValues(),
      refreshVerified: () => {
        if (confirmed === null) return;
        void applyUpdatedNote(queryClient, { note: confirmed, previousCharacterIds });
      },
      verify: async () => {
        const { notes } = await readEntityNotes(entity);
        const fresh = notes.find(({ id }) => id === note.id);
        confirmed = fresh ?? null;
        return fresh !== undefined && isNotePatchSaved({ note: fresh, patch });
      },
      write: async () => {
        onLeavesContextChange(leavesContext);
        try {
          return await updateNote.mutateAsync({ input: patch, noteId: note.id });
        } catch (error) {
          onLeavesContextChange(false);
          throw error;
        }
      },
    });
  }

  return (
    <NoteForm
      baseline={baseline}
      isRepeatBlocked={outcome.isUnresolved}
      onCancel={onCancel}
      onDraftChange={onDraftChange}
      onSubmit={save}
      outcome={outcome}
      submitLabel={tForm("save")}
      target={opened}
    >
      {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
      {isLaterInputLeft ? <FormBanner variant="success">{tForm("laterInput")}</FormBanner> : null}
      <UnknownOutcomeNotice state={outcome.notice} />
    </NoteForm>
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
