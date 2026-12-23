"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { CHARACTER_FACT_ERROR_CODES } from "@app/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import type { FormDialogControls } from "@/hooks/use-form-dialog";

import { FormBanner } from "@/components/form-banner";
import { FormBookChangeDialog } from "@/components/form-book-change-dialog";
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogForm,
  FormDialogFrame,
} from "@/components/form-dialog-frame";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { useFormDialog } from "@/hooks/use-form-dialog";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { applyMappedFieldErrors, isApiErrorCode } from "@/lib/api-errors";
import { isPatchSaved } from "@/lib/is-patch-saved";

import type {
  CharacterFactFormTarget,
  CharacterFactFormValues,
} from "../model/character-fact-form-schema";

import { isCharacterFactGone, refreshCharacterFacts } from "../api/character-fact-mutation-effects";
import { readFreshCharacterFact } from "../api/read-fresh-character-fact";
import { useCreateCharacterFact } from "../api/use-create-character-fact";
import { useUpdateCharacterFact } from "../api/use-update-character-fact";
import {
  characterFactFormBooksOf,
  characterFactFormDefaults,
  characterFactFormPatch,
  toCreateCharacterFactInput,
} from "../model/character-fact-form-schema";
import { useCharacterFactForm } from "../model/use-character-fact-form";
import { CHARACTER_FACT_BOOK_FIELD_ID, CharacterFactBookField } from "./character-fact-book-field";
import { CharacterFactFormFields } from "./character-fact-form-fields";

type CharacterFactFormDialogProps = {
  characterId: string;
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
  onClose: () => void;
  open: boolean;
  returnFocusRef: RefObject<Nullable<HTMLElement>>;
  target: CharacterFactFormTarget;
};

const SERVER_CHECKED_FIELDS = ["chapter", "page", "text", "title"] as const;

export function CharacterFactFormDialog({
  characterId,
  fallbackFocusRef,
  onClose,
  open,
  returnFocusRef,
  target,
}: CharacterFactFormDialogProps) {
  const t = useTranslations("characters.facts.form");
  const dialog = useFormDialog({ onClose, open });
  const isEdit = target.mode === "edit";

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={isEdit ? t("editDescription") : t("createDescription")}
      onCloseAutoFocus={(event) => {
        const trigger = returnFocusRef.current;
        const focusTarget = trigger?.isConnected ? trigger : fallbackFocusRef.current;
        if (focusTarget === null || !focusTarget.isConnected) return;
        event.preventDefault();
        focusTarget.focus();
      }}
      size="reading"
      title={isEdit ? t("editTitle") : t("createTitle")}
    >
      <CharacterFactForm {...dialog.form} characterId={characterId} target={target} />
    </FormDialogFrame>
  );
}

function CharacterFactForm({
  characterId,
  onCancel,
  onDone,
  onDraftChange,
  target,
}: FormDialogControls & { characterId: string; target: CharacterFactFormTarget }) {
  const t = useTranslations("characters.facts.form");
  const tForm = useTranslations("common.form");
  const tToast = useTranslations("characters.facts.toast");
  const queryClient = useQueryClient();
  const createFact = useCreateCharacterFact();
  const updateFact = useUpdateCharacterFact();
  const outcome = useSubmissionOutcome();
  const formRef = useRef<HTMLFormElement>(null);
  const [baseline, setBaseline] = useState(() => characterFactFormDefaults(target));
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [isLaterInputLeft, setLaterInputLeft] = useState(false);
  const books = characterFactFormBooksOf(target);
  const isEdit = target.mode === "edit";
  const { bookChangeGuard, bookId, form, isChanged, pageMax, requestBookChange } =
    useCharacterFactForm({ baseline, books });
  const {
    control,
    formState: { errors, submitCount },
    getValues,
    handleSubmit,
    register,
    setError,
  } = form;
  const isUnchangedEdit = isEdit && !isChanged;
  const failureMessage = tToast(isEdit ? "updateError" : "createError");

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: isChanged,
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });
  useInvalidFieldFocus({ attempt: submitCount, containerRef: formRef, isBusy: outcome.isBusy });

  function explainRejection(error: unknown): Nullable<string> {
    if (isApiErrorCode(error, CHARACTER_FACT_ERROR_CODES.pageExceedsBook)) {
      setError("page", { message: t("errors.pageOutsideBook"), type: "server" });
      return null;
    }
    if (isCharacterFactGone(error)) return tToast("gone");
    const { isFullyHandled } = applyMappedFieldErrors({
      error,
      form,
      targetOf: ({ field }) => {
        const path = SERVER_CHECKED_FIELDS.find((name) => name === field);
        return path === undefined ? null : { message: tForm("errors.invalidValue"), path };
      },
    });
    return isFullyHandled ? null : failureMessage;
  }

  function settleRejection({ error, isMounted }: { error: unknown; isMounted: boolean }) {
    if (isMounted) setFormError(explainRejection(error));
    else toast.error(failureMessage);
  }

  function create({
    bookId: pickedBookId,
    values,
  }: {
    bookId: string;
    values: CharacterFactFormValues;
  }) {
    void outcome.submit({
      onRejected: settleRejection,
      onSaved: ({ isMounted }) => {
        toast.success(tToast("created"));
        if (isMounted) onDone();
      },
      refreshVerified: null,
      verify: null,
      write: () =>
        createFact.mutateAsync({
          bookId: pickedBookId,
          characterId,
          input: toCreateCharacterFactInput(values),
        }),
    });
  }

  function update({
    bookId: factBookId,
    factId,
    values,
  }: {
    bookId: string;
    factId: string;
    values: CharacterFactFormValues;
  }) {
    const patch = characterFactFormPatch({ baseline, current: values });
    if (patch === null) return;
    const scope = { bookId: factBookId, characterId, factId };
    void outcome.submit({
      onRejected: settleRejection,
      onSaved: ({ hasLaterInput, isMounted }) => {
        toast.success(tToast("updated"));
        if (!isMounted) return;
        if (hasLaterInput) {
          setBaseline(values);
          setLaterInputLeft(true);
          return;
        }
        onDone();
      },
      readInput: () => getValues(),
      refreshVerified: () => refreshCharacterFacts(queryClient, { characterId }),
      verify: async () => {
        const fresh = await readFreshCharacterFact(scope);
        return fresh !== null && isPatchSaved({ patch, record: fresh });
      },
      write: () => updateFact.mutateAsync({ ...scope, input: patch }),
    });
  }

  function save(values: CharacterFactFormValues) {
    if (outcome.isUnresolved) return;
    if (values.bookId === null) return;
    setFormError(null);
    setLaterInputLeft(false);
    if (target.mode === "create") {
      create({ bookId: values.bookId, values });
      return;
    }
    update({ bookId: values.bookId, factId: target.fact.id, values });
  }

  return (
    <>
      <FormDialogForm
        isBusy={outcome.isBusy}
        onSubmit={(event) => void handleSubmit(save)(event)}
        ref={formRef}
      >
        <FormDialogBody>
          <CharacterFactBookField
            books={books}
            error={errors.bookId}
            onChange={requestBookChange}
            value={bookId}
          />
          <CharacterFactFormFields
            bookId={bookId}
            control={control}
            errors={errors}
            hasSavedChapter={baseline.chapter.trim() !== ""}
            pageMax={pageMax}
            register={register}
          />
          {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
          {isLaterInputLeft ? (
            <FormBanner variant="success">{tForm("laterInput")}</FormBanner>
          ) : null}
          <UnknownOutcomeNotice state={outcome.notice} />
        </FormDialogBody>
        <FormDialogFooter
          hint={isUnchangedEdit ? tForm("noChanges") : undefined}
          isBusy={outcome.isBusy}
          isSubmitDisabled={isUnchangedEdit || outcome.isUnresolved}
          onCancel={onCancel}
          submitLabel={isEdit ? tForm("save") : t("submitCreate")}
        />
      </FormDialogForm>
      <FormBookChangeDialog
        {...bookChangeGuard}
        bookFieldSelector={`#${CHARACTER_FACT_BOOK_FIELD_ID}`}
      />
    </>
  );
}
