"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { CHARACTER_FACT_ERROR_CODES, CHARACTER_FACT_INPUT_LIMITS } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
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
import { useBookPagesCount } from "@/features/books/api/use-book";
import { useCloseGuard } from "@/hooks/use-close-guard";
import { applyFieldErrors } from "@/lib/api-errors";
import { bookPageCeiling } from "@/lib/book-page-ceiling";
import { ApiError } from "@/lib/http-client";

import type {
  CharacterFactFormInput,
  CharacterFactFormMessages,
  CharacterFactFormTarget,
  CharacterFactFormValues,
} from "../model/character-fact-form-schema";

import { isCharacterFactGone } from "../api/character-fact-mutation-effects";
import { useFactsSummaryContains } from "../api/character-facts-summary";
import { useCreateCharacterFact } from "../api/use-create-character-fact";
import { useUpdateCharacterFact } from "../api/use-update-character-fact";
import {
  buildCharacterFactFormSchema,
  characterFactFormBooksOf,
  characterFactFormDefaults,
  initialFactBookIdOf,
  isFactBookSelectable,
  toCreateCharacterFactInput,
  toUpdateCharacterFactInput,
} from "../model/character-fact-form-schema";
import { CharacterFactBookField } from "./character-fact-book-field";
import { CharacterFactFormFields } from "./character-fact-form-fields";

type CharacterFactFormDialogProps = {
  characterId: string;
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
  onClose: () => void;
  onShowBookRecords: (bookId: string) => void;
  open: boolean;
  returnFocusRef: RefObject<Nullable<HTMLElement>>;
  target: CharacterFactFormTarget;
};

type CreatedFact = {
  bookId: string;
  factId: string;
};

export function CharacterFactFormDialog({
  characterId,
  fallbackFocusRef,
  onClose,
  onShowBookRecords,
  open,
  returnFocusRef,
  target,
}: CharacterFactFormDialogProps) {
  const t = useTranslations("characters.facts.form");
  const tToast = useTranslations("characters.facts.toast");
  const tDiscardChanges = useTranslations("common.discardChanges");
  const createFact = useCreateCharacterFact();
  const updateFact = useUpdateCharacterFact();
  const factsSummaryContains = useFactsSummaryContains(characterId);
  const isEdit = target.mode === "edit";
  const books = characterFactFormBooksOf(target);
  const [selectedBookId, setSelectedBookId] = useState(() => initialFactBookIdOf(books));
  const bookId = isFactBookSelectable({ bookId: selectedBookId, books }) ? selectedBookId : null;

  const pagesCount = useBookPagesCount(bookId);
  const pageCeiling = bookPageCeiling({
    pagesCount,
    technicalMax: CHARACTER_FACT_INPUT_LIMITS.pageMax,
  });
  const messages: CharacterFactFormMessages = {
    chapterTooLong: t("errors.chapterTooLong", { max: CHARACTER_FACT_INPUT_LIMITS.chapterMax }),
    pageExceedsBook: t("errors.pageExceedsBook", { max: pageCeiling.max }),
    pageNotPositive: t("errors.pageNotPositive"),
    pageTooLarge: t("errors.pageTooLarge"),
    textRequired: t("errors.textRequired"),
    textTooLong: t("errors.textTooLong", { max: CHARACTER_FACT_INPUT_LIMITS.textMax }),
    titleRequired: t("errors.titleRequired"),
    titleTooLong: t("errors.titleTooLong", { max: CHARACTER_FACT_INPUT_LIMITS.titleMax }),
  };

  const form = useForm<CharacterFactFormInput, unknown, CharacterFactFormValues>({
    defaultValues: characterFactFormDefaults(target),
    mode: "onTouched",
    resolver: (values, context, options) =>
      zodResolver(buildCharacterFactFormSchema(messages, pageCeiling))(values, context, options),
  });
  const {
    control,
    formState: { errors, isDirty, isSubmitting },
    getFieldState,
    getValues,
    handleSubmit,
    register,
    setError,
    setFocus,
    trigger,
  } = form;

  const guard = useCloseGuard({
    focusFallback: () => setFocus("title"),
    guardHistory: true,
    isDirty,
    isOpen: open,
    isPending: isSubmitting,
    onClose,
  });

  useEffect(() => {
    if (!getFieldState("page").isTouched && getValues("page") === null) return;
    void trigger("page");
  }, [bookId, getFieldState, getValues, pageCeiling.max, trigger]);

  function reportSaveError(error: unknown) {
    if (error instanceof ApiError && error.code === CHARACTER_FACT_ERROR_CODES.pageExceedsBook) {
      setError("page", { message: t("errors.pageOutsideBook") }, { shouldFocus: true });
      return;
    }
    if (applyFieldErrors(form, error)) return;
    if (isCharacterFactGone(error)) {
      toast.error(tToast("gone"));
      return;
    }
    toast.error(tToast(isEdit ? "updateError" : "createError"));
  }

  function announceCreated({ bookId: createdInBookId, factId }: CreatedFact) {
    if (factsSummaryContains(factId)) {
      toast.success(tToast("created"));
      return;
    }
    toast.success(tToast("createdHidden"), {
      action: {
        label: tToast("showBookRecords"),
        onClick: () => onShowBookRecords(createdInBookId),
      },
    });
  }

  const submit = handleSubmit(async (values) => {
    if (bookId === null) return;
    try {
      if (target.mode === "create") {
        const created = await createFact.mutateAsync({
          bookId,
          characterId,
          input: toCreateCharacterFactInput(values),
        });
        announceCreated({ bookId, factId: created.id });
        onClose();
        return;
      }
      const input = toUpdateCharacterFactInput(target.fact, values);
      if (input !== null) {
        await updateFact.mutateAsync({ bookId, characterId, factId: target.fact.id, input });
        toast.success(tToast("updated"));
      }
      onClose();
    } catch (error) {
      reportSaveError(error);
    }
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
          className="max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)] overflow-hidden sm:max-w-xl"
          onCloseAutoFocus={(event) => {
            const trigger = returnFocusRef.current;
            const focusTarget = trigger?.isConnected ? trigger : fallbackFocusRef.current;
            if (focusTarget === null || !focusTarget.isConnected) return;
            event.preventDefault();
            focusTarget.focus();
          }}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            setFocus("title");
          }}
        >
          <DialogHeader>
            <DialogTitle>{isEdit ? t("editTitle") : t("createTitle")}</DialogTitle>
            <DialogDescription>
              {isEdit ? t("editDescription") : t("createDescription")}
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex min-h-0 flex-col gap-4"
            noValidate
            onSubmit={(event) => {
              if (isSubmitting) {
                event.preventDefault();
                return;
              }
              void submit(event);
            }}
          >
            <div className="-mx-1 flex min-h-0 flex-col gap-4 overflow-y-auto px-1 py-0.5">
              <CharacterFactBookField
                books={books}
                disabled={isSubmitting}
                onChange={setSelectedBookId}
                value={bookId}
              />
              <CharacterFactFormFields
                bookId={bookId}
                control={control}
                errors={errors}
                pageMax={pageCeiling.max}
                register={register}
              />
            </div>
            <DialogFooter className="shrink-0">
              <Button
                disabled={isSubmitting}
                onClick={guard.requestClose}
                type="button"
                variant="secondary"
              >
                {t("cancel")}
              </Button>
              <Button
                disabled={isSubmitting || bookId === null || (isEdit && !isDirty)}
                loading={isSubmitting}
                type="submit"
              >
                {isEdit ? t("submitEdit") : t("submitCreate")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <DiscardChangesDialog
        cancelLabel={tDiscardChanges("cancel")}
        confirmLabel={tDiscardChanges("confirm")}
        description={t("discard.description")}
        title={t("discard.title")}
        {...guard.discardDialog}
      />
    </>
  );
}
