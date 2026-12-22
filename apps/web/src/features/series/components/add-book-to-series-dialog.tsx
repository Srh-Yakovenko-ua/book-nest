"use client";

import type { ReactNode } from "react";

import {
  BOOK_SERIES_ERROR_CODES,
  BOOK_SERIES_PART_NUMBER_TAKEN_CODE,
  BookPartNumberSchema,
} from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import type { BrowsedOptions } from "@/components/single-select-picker";

import { UiIcon } from "@/components/icons";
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
import { Label } from "@/components/ui/label";
import { NumberStepper } from "@/components/ui/number-stepper";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useFreshBookEdit } from "@/features/books";
import { useReadFreshBook } from "@/features/books/api/use-book";
import { BookSingleSelectPicker } from "@/features/books/components/book-single-select-picker";
import { isBookEditConflict } from "@/features/books/model/book-edit-conflict";
import {
  BookSelectOptionSchema,
  toBookSelectOption,
} from "@/features/books/model/book-select-option";
import { useBookPickerLabels } from "@/features/books/model/use-book-picker-labels";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { Link } from "@/i18n/navigation";
import { focusDialogContent } from "@/lib/dialog-initial-focus";
import { ApiError } from "@/lib/http-client";
import { linkSavedToast } from "@/lib/recovery-feedback";
import { BooksControllerListBookType } from "@/shared/api/generated/model";

const SERIES_BOOK_FIELD = {
  errorId: "add-book-error",
  id: "add-book-search",
  labelId: "add-book-label",
} as const;

const addBookFormSchema = z.object({
  book: BookSelectOptionSchema.nullable().refine((book) => book !== null),
  partNumber: BookPartNumberSchema.optional(),
});

type AddBookFormInput = z.input<typeof addBookFormSchema>;

type AddBookFormValues = z.output<typeof addBookFormSchema>;

type AddBookToSeriesDialogProps = {
  defaultPartNumber: number;
  onCloseAutoFocus?: (event: Event) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  seriesId: string;
};

const choiceCardClass =
  "flex w-full cursor-pointer items-center gap-3 rounded-lg border border-border bg-card p-4 text-left transition-colors hover:border-accent-border focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none";

export function AddBookToSeriesDialog({
  defaultPartNumber,
  onCloseAutoFocus,
  onOpenChange,
  open,
  seriesId,
}: AddBookToSeriesDialogProps) {
  const [isPending, setIsPending] = useState(false);

  const tCommon = useTranslations("common");

  return (
    <Dialog
      onOpenChange={(next) => {
        if (!next && isPending) return;
        onOpenChange(next);
      }}
      open={open}
    >
      <DialogContent
        aria-busy={isPending}
        className="sm:max-w-lg"
        closeLabel={tCommon("close")}
        onCloseAutoFocus={onCloseAutoFocus}
        onOpenAutoFocus={focusDialogContent}
      >
        {open ? (
          <AddBookFlow
            defaultPartNumber={defaultPartNumber}
            onDone={() => onOpenChange(false)}
            onPendingChange={setIsPending}
            seriesId={seriesId}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function AddBookFlow({
  defaultPartNumber,
  onDone,
  onPendingChange,
  seriesId,
}: {
  defaultPartNumber: number;
  onDone: () => void;
  onPendingChange: (isPending: boolean) => void;
  seriesId: string;
}) {
  const [step, setStep] = useState<"choose" | "search">("choose");

  if (step === "choose") {
    return (
      <ChooseStep
        defaultPartNumber={defaultPartNumber}
        onSearch={() => setStep("search")}
        seriesId={seriesId}
      />
    );
  }

  return (
    <AddBookForm
      defaultPartNumber={defaultPartNumber}
      onBack={() => setStep("choose")}
      onDone={onDone}
      onPendingChange={onPendingChange}
      seriesId={seriesId}
    />
  );
}

function AddBookForm({
  defaultPartNumber,
  onBack,
  onDone,
  onPendingChange,
  seriesId,
}: {
  defaultPartNumber: number;
  onBack: () => void;
  onDone: () => void;
  onPendingChange: (isPending: boolean) => void;
  seriesId: string;
}) {
  const t = useTranslations("series.addBookDialog");
  const tPicker = useTranslations("books.singlePicker");
  const tToast = useTranslations("series.toast");
  const tEditConflict = useTranslations("books.editConflict");

  const labels = useBookPickerLabels();
  const {
    control,
    formState: { errors },
    handleSubmit,
    setError,
  } = useForm<AddBookFormInput, unknown, AddBookFormValues>({
    defaultValues: { book: null, partNumber: defaultPartNumber },
    resolver: zodResolver(addBookFormSchema),
  });
  const selectedBook = useWatch({ control, name: "book" });
  const partNumber = useWatch({ control, name: "partNumber" }) ?? defaultPartNumber;
  const serverError = errors.root?.server?.message;

  const linkBook = useFreshBookEdit({
    id: selectedBook?.id ?? "",
    isAsShown: (fresh) => fresh.series === null,
  });
  const readFreshBook = useReadFreshBook();
  const { isChecking, notice, submit } = useSubmissionOutcome();

  const createHref = `/books/new?seriesId=${seriesId}&partNumber=${partNumber}`;

  function noticeFor({ optionCount }: BrowsedOptions): ReactNode {
    if (optionCount > 0) return null;
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border px-4 py-8 text-center">
        <p className="text-sm font-medium text-ink">{t("empty")}</p>
        <p className="text-xs text-muted-foreground">{t("emptyHint")}</p>
        <Button asChild size="sm" variant="secondary">
          <Link href={createHref}>
            <UiIcon name="plus" size={16} />
            {t("createNew")}
          </Link>
        </Button>
      </div>
    );
  }

  function reportLinkError(error: unknown) {
    const fieldErrors = error instanceof ApiError ? (error.fieldErrors ?? []) : [];
    const codes = new Set(fieldErrors.map((fieldError) => fieldError.code));
    if (codes.has(BOOK_SERIES_ERROR_CODES.authorsConflict)) {
      setError("book", { message: t("authorsConflict") });
      return;
    }
    if (codes.has(BOOK_SERIES_PART_NUMBER_TAKEN_CODE)) {
      setError("partNumber", { message: t("partNumberTaken") });
      return;
    }
    if (codes.has(BOOK_SERIES_ERROR_CODES.partNumberExceedsTotal)) {
      setError("partNumber", { message: t("partNumberExceedsTotal") });
      return;
    }
    setError("root.server", {
      message: isBookEditConflict(error) ? tEditConflict("title") : t("genericError"),
    });
  }

  const onSubmit = handleSubmit(({ book, partNumber: chosenPartNumber }) => {
    if (book === null) return;
    onPendingChange(true);
    void submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) reportLinkError(error);
        else toast.error(t("genericError"));
      },
      onSaved: ({ isMounted, result }) => {
        linkSavedToast({ toastId: toast.success(tToast("bookAdded")), write: result });
        if (isMounted) onDone();
      },
      verify: async () => (await readFreshBook(book.id)).series?.id === seriesId,
      write: () =>
        linkBook
          .mutateAsync({ bookType: "series_part", partNumber: chosenPartNumber, seriesId })
          .finally(() => onPendingChange(false)),
    });
  });

  return (
    <>
      <DialogHeader>
        <button
          className="inline-flex w-fit cursor-pointer items-center gap-1 text-xs text-muted-foreground hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
          disabled={linkBook.isPending}
          onClick={onBack}
          type="button"
        >
          <UiIcon aria-hidden name="arrow-left" size={16} />
          {t("back")}
        </button>
        <DialogTitle>{t("title")}</DialogTitle>
        <DialogDescription>{t("description")}</DialogDescription>
      </DialogHeader>

      <form className="flex flex-col gap-4" noValidate onSubmit={onSubmit}>
        <div className="flex flex-col gap-2">
          <Label htmlFor={SERIES_BOOK_FIELD.id} id={SERIES_BOOK_FIELD.labelId}>
            {tPicker("label")}
          </Label>
          <Controller
            control={control}
            name="book"
            render={({ field }) => (
              <BookSingleSelectPicker
                baseParams={{ bookType: BooksControllerListBookType.solo }}
                describedBy={errors.book?.message ? SERIES_BOOK_FIELD.errorId : undefined}
                disabled={linkBook.isPending || isChecking}
                id={SERIES_BOOK_FIELD.id}
                invalid={errors.book !== undefined}
                labelledBy={SERIES_BOOK_FIELD.labelId}
                labels={labels}
                onChange={(book) => field.onChange(toBookSelectOption(book))}
                ref={field.ref}
                renderBrowseNotice={noticeFor}
                required
                value={field.value}
              />
            )}
          />
          <FieldError error={errors.book} id={SERIES_BOOK_FIELD.errorId} />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="add-book-part-number">{t("partNumber")}</Label>
          <Controller
            control={control}
            name="partNumber"
            render={({ field }) => (
              <NumberStepper
                describedBy={errors.partNumber?.message ? "add-book-part-number-error" : undefined}
                id="add-book-part-number"
                max={BookPartNumberSchema.maxValue ?? undefined}
                min={BookPartNumberSchema.minValue ?? undefined}
                onValueChange={field.onChange}
                size="sm"
                value={field.value ?? defaultPartNumber}
              />
            )}
          />
          <FieldError error={errors.partNumber} id="add-book-part-number-error" />
        </div>

        {serverError === undefined ? null : (
          <p
            className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
            role="alert"
          >
            {serverError}
          </p>
        )}

        <UnknownOutcomeNotice state={notice} />

        <DialogFooter>
          <Button disabled={linkBook.isPending} onClick={onDone} type="button" variant="secondary">
            {t("cancel")}
          </Button>
          <Button
            disabled={selectedBook === null || linkBook.isPending || isChecking}
            loading={linkBook.isPending}
            type="submit"
          >
            {t("submit")}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

function ChooseStep({
  defaultPartNumber,
  onSearch,
  seriesId,
}: {
  defaultPartNumber: number;
  onSearch: () => void;
  seriesId: string;
}) {
  const t = useTranslations("series.addBookDialog");
  const createHref = `/books/new?seriesId=${seriesId}&partNumber=${defaultPartNumber}`;

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("chooseTitle")}</DialogTitle>
        <DialogDescription>{t("chooseDescription")}</DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-3">
        <button className={choiceCardClass} onClick={onSearch} type="button">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-icon">
            <UiIcon aria-hidden name="search" size={20} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-sm font-semibold text-ink">{t("optionSearchTitle")}</span>
            <span className="text-xs text-muted-foreground">{t("optionSearchSubtitle")}</span>
          </span>
          <UiIcon
            aria-hidden
            className="shrink-0 text-muted-foreground"
            name="chevron-right"
            size={18}
          />
        </button>

        <Link className={choiceCardClass} href={createHref}>
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-icon">
            <UiIcon aria-hidden name="sparkles" size={20} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-sm font-semibold text-ink">{t("optionCreateTitle")}</span>
            <span className="text-xs text-muted-foreground">{t("optionCreateSubtitle")}</span>
          </span>
          <UiIcon
            aria-hidden
            className="shrink-0 text-muted-foreground"
            name="chevron-right"
            size={18}
          />
        </Link>
      </div>
    </>
  );
}
