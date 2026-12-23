"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";

import type { BookSelectOption } from "@/features/books/model/book-select-option";

import { FormBanner } from "@/components/form-banner";
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogForm,
  FormDialogFrame,
} from "@/components/form-dialog-frame";
import { FieldError } from "@/components/ui/field-error";
import { Label } from "@/components/ui/label";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { BookSingleSelectPicker } from "@/features/books/components/book-single-select-picker";
import { toBookSelectOption } from "@/features/books/model/book-select-option";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";

import { useConfirmCharacterInBook } from "../api/use-confirm-character-in-book";
import { useCreateCharacterInBook } from "../api/use-create-character-in-book";
import { toLinkExistingCharacterInBook } from "../model/add-character-schema";

type AddAppearanceFormProps = Omit<FormDialogControls, "onDone"> &
  Pick<CharacterAddAppearanceDialogProps, "characterId" | "linkedBookIds" | "onLinked">;

type CharacterAddAppearanceDialogProps = {
  characterId: string;
  linkedBookIds: readonly string[];
  onLinked: (bookId: string) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function CharacterAddAppearanceDialog({
  characterId,
  linkedBookIds,
  onLinked,
  onOpenChange,
  open,
}: CharacterAddAppearanceDialogProps) {
  const t = useTranslations("characters.page.hub.books.addAppearance");
  const linkedRef = useRef(false);
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });

  function keepFocusOnLinkedBook(event: Event) {
    if (!linkedRef.current) return;
    linkedRef.current = false;
    event.preventDefault();
  }

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={t("description")}
      onCloseAutoFocus={keepFocusOnLinkedBook}
      size="extended"
      title={t("title")}
    >
      <AddAppearanceForm
        characterId={characterId}
        key={characterId}
        linkedBookIds={linkedBookIds}
        onCancel={dialog.form.onCancel}
        onDraftChange={dialog.form.onDraftChange}
        onLinked={(bookId) => {
          linkedRef.current = true;
          dialog.form.onDone(() => onLinked(bookId));
        }}
      />
    </FormDialogFrame>
  );
}

function AddAppearanceForm({
  characterId,
  linkedBookIds,
  onCancel,
  onDraftChange,
  onLinked,
}: AddAppearanceFormProps) {
  const t = useTranslations("characters.page.hub.books.addAppearance");
  const tPicker = useTranslations("characters.page.hub.books.addAppearance.picker");
  const tForm = useTranslations("common.form");
  const tFormErrors = useTranslations("common.form.errors");
  const tRequired = useTranslations("common.form.required");
  const formRef = useRef<HTMLFormElement>(null);
  const errorId = useId();
  const labelId = useId();
  const pickerId = useId();
  const [book, setBook] = useState<Nullable<BookSelectOption>>(null);
  const [attempt, setAttempt] = useState(0);
  const [hasUnsavedLaterInput, setHasUnsavedLaterInput] = useState(false);
  const latestBookIdRef = useRef<Nullable<string>>(null);
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const linkCharacter = useCreateCharacterInBook();
  const confirmInBook = useConfirmCharacterInBook();
  const { isBusy, isUnresolved, notice, submit } = useSubmissionOutcome();
  const isBookMissing = attempt > 0 && book === null;

  useEffect(() => {
    latestBookIdRef.current = book?.id ?? null;
  });

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: book !== null,
    isPending: isBusy,
    isUnresolved,
  });
  useInvalidFieldFocus({ attempt, containerRef: formRef, isBusy });

  function linkBook() {
    if (isUnresolved) return;
    setAttempt((previous) => previous + 1);
    setFormError(null);
    setHasUnsavedLaterInput(false);
    if (book === null) return;
    void submit({
      onRejected: ({ error, isMounted }) => {
        if (!isMounted) {
          toast.error(t("linkError"));
          return;
        }
        setFormError(
          isApiErrorStatus(error, HTTP_STATUS.notFound) ? tFormErrors("gone") : t("linkError"),
        );
      },
      onSaved: ({ hasLaterInput, isMounted }) => {
        toast.success(t("linked", { title: book.title }));
        if (!isMounted) return;
        if (hasLaterInput && latestBookIdRef.current !== null) {
          setHasUnsavedLaterInput(true);
          return;
        }
        onLinked(book.id);
      },
      readInput: () => latestBookIdRef.current,
      refreshVerified: null,
      verify: () => confirmInBook({ bookId: book.id, characterId }),
      write: () =>
        linkCharacter.mutateAsync({
          bookId: book.id,
          input: toLinkExistingCharacterInBook(characterId),
        }),
    });
  }

  return (
    <FormDialogForm isBusy={isBusy} onSubmit={linkBook} ref={formRef}>
      <FormDialogBody>
        <div className="flex flex-col gap-2">
          <Label htmlFor={pickerId} id={labelId}>
            {t("book")}
          </Label>
          <BookSingleSelectPicker
            describedBy={isBookMissing ? errorId : undefined}
            excludedBookIds={linkedBookIds}
            id={pickerId}
            invalid={isBookMissing}
            labelledBy={labelId}
            labels={{
              change: tPicker("change"),
              collapse: tPicker("collapse"),
              empty: tPicker("empty"),
              loadError: tPicker("loadError"),
              loading: tPicker("loading"),
              loadMoreError: tPicker("loadMoreError"),
              noMatch: tPicker("noMatch"),
              results: tPicker("results"),
              resultsCount: (count) => tPicker("resultsCount", { count }),
              retry: tPicker("retry"),
              search: tPicker("search"),
            }}
            onChange={(next) => setBook(toBookSelectOption(next))}
            required
            value={book}
          />
          <FieldError
            error={isBookMissing ? { message: tRequired("book") } : undefined}
            id={errorId}
          />
        </div>
        {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
        {hasUnsavedLaterInput ? (
          <FormBanner variant="success">{tForm("laterInput")}</FormBanner>
        ) : null}
        <UnknownOutcomeNotice state={notice} />
      </FormDialogBody>
      <FormDialogFooter
        isBusy={isBusy}
        isSubmitDisabled={isUnresolved}
        onCancel={onCancel}
        submitLabel={t("submit")}
      />
    </FormDialogForm>
  );
}
