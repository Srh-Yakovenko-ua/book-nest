"use client";

import type { CreateQuoteInput, Nullable, QuoteView, UpdateQuoteInput } from "@app/shared";
import type { Control, FieldErrors } from "react-hook-form";

import { QUOTE_INPUT_LIMITS } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { useEffect, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import type { BookSelectOption } from "@/features/books/model/book-select-option";
import type { MutationErrorClass } from "@/lib/api-errors";
import type { BookPageCeiling } from "@/lib/book-page-ceiling";

import { UiIcon } from "@/components/icons";
import { PickerNoEntities } from "@/components/picker-no-entities";
import { SuggestionCombobox } from "@/components/suggestion-combobox";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  UnknownOutcomeNotice,
  type UnknownOutcomeState,
} from "@/components/unknown-outcome-notice";
import { useBookPagesCount } from "@/features/books/api/use-book";
import { useBookChapters } from "@/features/books/api/use-book-chapters";
import { useLibraryPresence } from "@/features/books/api/use-library-presence";
import { BookSingleSelectPicker } from "@/features/books/components/book-single-select-picker";
import { BookSingleSelectValue } from "@/features/books/components/book-single-select-value";
import { BOOK_CREATE_PATH } from "@/features/books/model/book-create-href";
import {
  BookSelectOptionSchema,
  toBookSelectOption,
} from "@/features/books/model/book-select-option";
import { classifyMutationError } from "@/lib/api-errors";
import {
  blockNegativeNumberKeys,
  blockNegativeNumberPaste,
} from "@/lib/block-negative-number-keys";
import { bookPageCeiling } from "@/lib/book-page-ceiling";
import { keepFocusInDialogWhileDisabled } from "@/lib/dialog-initial-focus";
import { linkSavedToast } from "@/lib/recovery-feedback";

import type { QuoteDraft, QuoteSubmissionOutcome } from "../model/quote-submission";

import { useCreateQuote, useUpdateQuote } from "../api/use-quote-mutations";
import { quoteResubmission } from "../model/quote-submission";
import { useQuoteSubmission } from "../model/use-quote-submission";

type QuoteDialogProps = (
  | { book: BookSelectOption; mode: "create" }
  | { book: BookSelectOption; mode: "edit"; quote: QuoteView }
  | { mode: "createWithBookPicker" }
) & {
  onCloseAutoFocus?: (event: Event) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

type QuoteFormValues = {
  book: Nullable<BookSelectOption>;
  chapter: string;
  comment: string;
  isFavorite: boolean;
  isSpoiler: boolean;
  page: string;
  text: string;
};

type QuoteMessages = {
  bookRequired: string;
  chapterMax: string;
  commentMax: string;
  pageExceedsBook: string;
  pageMax: string;
  pageMin: string;
  pageWhole: string;
  textMax: string;
  textRequired: string;
};

type UpdateFailure = MutationErrorClass["kind"];

const QUOTE_BOOK_FIELD = {
  addFirstBookHref: BOOK_CREATE_PATH,
  labelId: "quote-book-label",
} as const;

export function QuoteDialog(props: QuoteDialogProps) {
  const { onCloseAutoFocus, onOpenChange, open } = props;
  const createQuote = useCreateQuote();
  const updateQuote = useUpdateQuote();
  const [dirty, setDirty] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);

  const book = props.mode === "createWithBookPicker" ? null : props.book;
  const isSaving = createQuote.isPending || updateQuote.isPending;

  function close() {
    setDirty(false);
    onOpenChange(false);
  }

  function handleOpenChange(next: boolean) {
    if (next) {
      onOpenChange(true);
      return;
    }
    if (isSaving) return;
    if (!dirty) {
      close();
      return;
    }
    setDiscardOpen(true);
  }

  return (
    <Dialog onOpenChange={handleOpenChange} open={open}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-xl"
        onCloseAutoFocus={onCloseAutoFocus}
        onOpenAutoFocus={keepFocusInDialogWhileDisabled}
      >
        {open ? (
          <>
            <QuoteForm
              book={book}
              createQuote={createQuote}
              onCancel={() => handleOpenChange(false)}
              onDirtyChange={setDirty}
              onDone={close}
              quote={props.mode === "edit" ? props.quote : undefined}
              updateQuote={updateQuote}
            />
            <DiscardQuoteDialog
              onConfirm={() => {
                setDiscardOpen(false);
                close();
              }}
              onOpenChange={setDiscardOpen}
              open={discardOpen}
            />
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function buildPayload(values: QuoteFormValues) {
  const chapter = values.chapter.trim();
  const comment = values.comment.trim();
  const page = values.page.trim();

  return {
    chapter: chapter.length === 0 ? null : chapter,
    comment: comment.length === 0 ? null : comment,
    isFavorite: values.isFavorite,
    isSpoiler: values.isSpoiler,
    page: page.length === 0 ? null : Number(page),
    text: values.text.trim(),
  } satisfies CreateQuoteInput & UpdateQuoteInput;
}

function buildSchema(messages: QuoteMessages, pageCeiling: BookPageCeiling) {
  const isBlank = (value: string) => value.trim().length === 0;

  return z.object({
    book: BookSelectOptionSchema.nullable().refine((value) => value !== null, {
      message: messages.bookRequired,
    }),
    chapter: z.string().refine((value) => value.trim().length <= QUOTE_INPUT_LIMITS.chapterMax, {
      message: messages.chapterMax,
    }),
    comment: z.string().refine((value) => value.trim().length <= QUOTE_INPUT_LIMITS.commentMax, {
      message: messages.commentMax,
    }),
    isFavorite: z.boolean(),
    isSpoiler: z.boolean(),
    page: z
      .string()
      .refine((value) => isBlank(value) || Number.isInteger(Number(value)), {
        message: messages.pageWhole,
      })
      .refine((value) => isBlank(value) || Number(value) >= QUOTE_INPUT_LIMITS.pageMin, {
        message: messages.pageMin,
      })
      .refine((value) => isBlank(value) || Number(value) <= pageCeiling.max, {
        message: pageCeiling.source === "book" ? messages.pageExceedsBook : messages.pageMax,
      }),
    text: z
      .string()
      .refine((value) => !isBlank(value), { message: messages.textRequired })
      .refine((value) => value.trim().length <= QUOTE_INPUT_LIMITS.textMax, {
        message: messages.textMax,
      }),
  });
}

function creationNotice({
  onCheck,
  outcome,
}: {
  onCheck: () => void;
  outcome: Nullable<QuoteSubmissionOutcome>;
}): Nullable<UnknownOutcomeState> {
  if (outcome === null) return null;
  if (outcome.kind !== "unresolved") return { kind: outcome.kind };
  return { hasCheckFailed: outcome.hasCheckFailed, kind: outcome.kind, onCheck };
}

function DiscardQuoteDialog({
  onConfirm,
  onOpenChange,
  open,
}: {
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) {
  const t = useTranslations("quotes.discard");

  return (
    <AlertDialog onOpenChange={onOpenChange} open={open}>
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogMedia>
            <UiIcon name="alert-triangle" size={24} />
          </AlertDialogMedia>
          <AlertDialogTitle>{t("title")}</AlertDialogTitle>
          <AlertDialogDescription>{t("description")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} variant="destructive">
            {t("confirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function QuoteBookField({
  control,
  error,
}: {
  control: Control<QuoteFormValues>;
  error: FieldErrors<QuoteFormValues>["book"];
}) {
  const t = useTranslations("quotes.dialog");
  const tPicker = useTranslations("quotes.dialog.bookPicker");
  const tBooks = useTranslations("books");
  const library = useLibraryPresence();
  const hasNoBooks = library.kind === "ready" && library.total === 0;

  return (
    <div className="flex flex-col gap-2">
      <Label id={QUOTE_BOOK_FIELD.labelId}>
        {t("book")}{" "}
        <span aria-hidden className="text-destructive">
          *
        </span>
      </Label>
      {hasNoBooks ? (
        <PickerNoEntities
          action={{
            href: QUOTE_BOOK_FIELD.addFirstBookHref,
            icon: "plus",
            label: tBooks("firstBook.cta"),
          }}
          message={tPicker("noBooks")}
        />
      ) : (
        <Controller
          control={control}
          name="book"
          render={({ field }) => (
            <BookSingleSelectPicker
              describedBy={error === undefined ? undefined : "quote-book-error"}
              id="quote-book"
              invalid={error !== undefined}
              labelledBy={QUOTE_BOOK_FIELD.labelId}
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
              onChange={(nextBook) => field.onChange(toBookSelectOption(nextBook))}
              ref={field.ref}
              required
              value={field.value}
            />
          )}
        />
      )}
      <FieldError error={error} id="quote-book-error" />
    </div>
  );
}

function quoteDraftOf(values: QuoteFormValues): Nullable<QuoteDraft> {
  if (values.book === null) return null;
  return { bookId: values.book.id, input: buildPayload(values) };
}

function QuoteForm({
  book,
  createQuote,
  onCancel,
  onDirtyChange,
  onDone,
  quote,
  updateQuote,
}: {
  book: Nullable<BookSelectOption>;
  createQuote: ReturnType<typeof useCreateQuote>;
  onCancel: () => void;
  onDirtyChange: (dirty: boolean) => void;
  onDone: () => void;
  quote?: QuoteView;
  updateQuote: ReturnType<typeof useUpdateQuote>;
}) {
  const t = useTranslations("quotes.dialog");
  const tErrors = useTranslations("quotes.dialog.errors");
  const tActions = useTranslations("quotes.actions");
  const tContentState = useTranslations("common.contentState");
  const [updateFailure, setUpdateFailure] = useState<Nullable<UpdateFailure>>(null);

  const isEdit = quote !== undefined;
  const pending = isEdit ? updateQuote.isPending : createQuote.isPending;

  const {
    control,
    formState: { errors, isDirty },
    getFieldState,
    getValues,
    handleSubmit,
    register,
    trigger,
  } = useForm<QuoteFormValues>({
    defaultValues: toDefaults(book, quote),
    mode: "onTouched",
    resolver: (values, context, options) =>
      zodResolver(buildSchema(messages, pageCeiling))(values, context, options),
  });

  const creation = useQuoteSubmission({
    createQuote,
    onCreated: onDone,
    readDraft: () => quoteDraftOf(getValues()),
  });

  const selectedBook = useWatch({ control, name: "book" });
  const pagesCount = useBookPagesCount(selectedBook?.id ?? null);
  const chaptersQuery = useBookChapters(selectedBook?.id ?? null, { enabled: true });
  const pageCeiling = bookPageCeiling({ pagesCount, technicalMax: QUOTE_INPUT_LIMITS.pageMax });
  const messages: QuoteMessages = {
    bookRequired: tErrors("bookRequired"),
    chapterMax: tErrors("chapterMax", { max: QUOTE_INPUT_LIMITS.chapterMax }),
    commentMax: tErrors("commentMax", { max: QUOTE_INPUT_LIMITS.commentMax }),
    pageExceedsBook: tErrors("pageExceedsBook", { max: pageCeiling.max }),
    pageMax: tErrors("pageMax", { max: pageCeiling.max }),
    pageMin: tErrors("pageMin"),
    pageWhole: tErrors("pageWhole"),
    textMax: tErrors("textMax", { max: QUOTE_INPUT_LIMITS.textMax }),
    textRequired: tErrors("textRequired"),
  };

  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange]);

  useEffect(() => {
    if (!getFieldState("page").isTouched && getValues("page") === "") return;
    void trigger("page");
  }, [getFieldState, getValues, pageCeiling.max, trigger]);

  const text = useWatch({ control, name: "text" });
  const comment = useWatch({ control, name: "comment" });
  const draft = useWatch({ compute: quoteDraftOf, control });
  const resubmission =
    draft === null ? "new" : quoteResubmission({ draft, outcome: creation.outcome });

  const onSubmit = handleSubmit((values) => {
    if (quote !== undefined) {
      setUpdateFailure(null);
      updateQuote.mutate(
        { bookId: quote.bookId, input: buildPayload(values), quoteId: quote.id },
        {
          onError: (error) => setUpdateFailure(classifyMutationError(error).kind),
          onSuccess: (updated) => {
            linkSavedToast({ toastId: toast.success(t("editSuccess")), write: updated });
            onDone();
          },
        },
      );
      return;
    }

    const submitted = quoteDraftOf(values);
    if (submitted !== null) void creation.submit(submitted);
  });

  const createLabel = resubmission === "replay" ? tContentState("tryAgain") : t("addSubmit");
  const isRejected = creation.isRejected || updateFailure === "rejected";
  const submitDisabled = text.trim().length === 0 || pending || resubmission === "blocked";

  return (
    <form className="flex flex-col gap-5" noValidate onSubmit={onSubmit}>
      <DialogHeader>
        <DialogTitle className="font-heading text-2xl">
          {isEdit ? t("editTitle") : t("addTitle")}
        </DialogTitle>
        <DialogDescription className="sr-only">
          {isEdit ? t("editDescription") : t("addDescription")}
        </DialogDescription>
        <Image
          alt=""
          aria-hidden
          className="pointer-events-none absolute top-3 right-14 hidden select-none sm:block"
          height={64}
          src="/illustrations/leaf-2.png"
          unoptimized
          width={96}
        />
      </DialogHeader>

      {book === null ? (
        <QuoteBookField control={control} error={errors.book} />
      ) : (
        <div
          aria-labelledby={QUOTE_BOOK_FIELD.labelId}
          className="flex flex-col gap-2"
          role="group"
        >
          <Label id={QUOTE_BOOK_FIELD.labelId}>{t("book")}</Label>
          <BookSingleSelectValue book={book} />
        </div>
      )}

      <div className="flex flex-col gap-2">
        <Label htmlFor="quote-text">
          {t("text")}{" "}
          <span aria-hidden className="text-destructive">
            *
          </span>
        </Label>
        <div className="relative">
          <Textarea
            aria-describedby={errors.text ? "quote-text-error" : undefined}
            aria-invalid={errors.text !== undefined}
            aria-required
            className="min-h-32 pb-7"
            id="quote-text"
            placeholder={t("textPlaceholder")}
            {...register("text")}
          />
          <span className="pointer-events-none absolute right-3 bottom-2 text-xs text-muted-foreground tabular-nums">
            {`${text.length} / ${QUOTE_INPUT_LIMITS.textMax}`}
          </span>
        </div>
        <FieldError error={errors.text} id="quote-text-error" />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="flex flex-1 flex-col gap-2">
          <Label htmlFor="quote-chapter">{t("chapter")}</Label>
          <Controller
            control={control}
            name="chapter"
            render={({ field }) => (
              <SuggestionCombobox
                describedBy={errors.chapter ? "quote-chapter-error" : undefined}
                id="quote-chapter"
                invalid={errors.chapter !== undefined}
                maxLength={QUOTE_INPUT_LIMITS.chapterMax}
                onChange={field.onChange}
                options={chaptersQuery.data ?? []}
                placeholder={t("chapterPlaceholder")}
                value={field.value}
              />
            )}
          />
          <FieldError error={errors.chapter} id="quote-chapter-error" />
        </div>

        <div className="flex flex-1 flex-col gap-2">
          <Label htmlFor="quote-page">{t("page")}</Label>
          <Input
            aria-describedby={errors.page ? "quote-page-error" : undefined}
            aria-invalid={errors.page !== undefined}
            className="h-10"
            id="quote-page"
            inputMode="numeric"
            max={pageCeiling.max}
            min={QUOTE_INPUT_LIMITS.pageMin}
            onKeyDown={blockNegativeNumberKeys}
            onPaste={blockNegativeNumberPaste}
            placeholder={t("pagePlaceholder")}
            step="1"
            type="number"
            {...register("page")}
          />
          <FieldError error={errors.page} id="quote-page-error" />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="quote-comment">{t("comment")}</Label>
        <div className="relative">
          <Textarea
            aria-describedby={errors.comment ? "quote-comment-error" : undefined}
            aria-invalid={errors.comment !== undefined}
            className="min-h-24 pb-7"
            id="quote-comment"
            placeholder={t("commentPlaceholder")}
            {...register("comment")}
          />
          <span className="pointer-events-none absolute right-3 bottom-2 text-xs text-muted-foreground tabular-nums">
            {`${comment.length} / ${QUOTE_INPUT_LIMITS.commentMax}`}
          </span>
        </div>
        <FieldError error={errors.comment} id="quote-comment-error" />
      </div>

      <div className="flex flex-col gap-4">
        <Controller
          control={control}
          name="isSpoiler"
          render={({ field }) => (
            <div className="flex items-start gap-3">
              <Switch
                aria-describedby="quote-is-spoiler-help"
                checked={field.value}
                className="mt-0.5"
                id="quote-is-spoiler"
                onCheckedChange={field.onChange}
              />
              <div className="flex flex-col gap-0.5">
                <Label htmlFor="quote-is-spoiler">{t("spoilerToggle")}</Label>
                <p className="text-xs text-muted-foreground" id="quote-is-spoiler-help">
                  {t("spoilerToggleHelper")}
                </p>
              </div>
            </div>
          )}
        />

        <Controller
          control={control}
          name="isFavorite"
          render={({ field }) => (
            <div className="flex items-start gap-3">
              <Switch
                checked={field.value}
                className="mt-0.5"
                id="quote-is-favorite"
                onCheckedChange={field.onChange}
              />
              <div className="flex flex-col gap-0.5">
                <Label htmlFor="quote-is-favorite">{t("favoriteToggle")}</Label>
                <p className="text-xs text-muted-foreground">{t("favoriteToggleHelper")}</p>
              </div>
            </div>
          )}
        />
      </div>

      {isRejected ? (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
          {tErrors("generic")}
        </p>
      ) : null}

      <UnknownOutcomeNotice
        state={
          updateFailure === "unknown"
            ? { hasCheckFailed: false, kind: "unresolved", onCheck: null }
            : creationNotice({ onCheck: creation.recheck, outcome: creation.outcome })
        }
      />

      <DialogFooter>
        <Button disabled={pending} onClick={onCancel} type="button" variant="secondary">
          {tActions("cancel")}
        </Button>
        <Button disabled={submitDisabled} loading={pending} type="submit">
          <UiIcon name="sprig" size={16} />
          {isEdit ? t("editSubmit") : createLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}

function toDefaults(book: Nullable<BookSelectOption>, quote?: QuoteView): QuoteFormValues {
  return {
    book,
    chapter: quote?.chapter ?? "",
    comment: quote?.comment ?? "",
    isFavorite: quote?.isFavorite ?? false,
    isSpoiler: quote?.isSpoiler ?? false,
    page: quote?.page == null ? "" : String(quote.page),
    text: quote?.text ?? "",
  };
}
