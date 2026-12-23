"use client";

import type { ReactNode } from "react";

import {
  BOOK_SERIES_ERROR_CODES,
  BOOK_SERIES_PART_NUMBER_TAKEN_CODE,
  BookPartNumberSchema,
} from "@app/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import type { BrowsedOptions } from "@/components/single-select-picker";

import { FormBanner } from "@/components/form-banner";
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogForm,
  FormDialogFrame,
} from "@/components/form-dialog-frame";
import { FormFieldLabel } from "@/components/form-field-label";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { NumberStepper } from "@/components/ui/number-stepper";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useFreshBookEdit } from "@/features/books";
import { bookChangeEffects } from "@/features/books/api/book-change-effects";
import { useReadFreshBook } from "@/features/books/api/use-book";
import { BookSingleSelectPicker } from "@/features/books/components/book-single-select-picker";
import { isBookEditConflict } from "@/features/books/model/book-edit-conflict";
import {
  BookSelectOptionSchema,
  toBookSelectOption,
} from "@/features/books/model/book-select-option";
import { useBookPickerLabels } from "@/features/books/model/use-book-picker-labels";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useLocalizedResolver } from "@/hooks/use-localized-resolver";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { Link, useRouter } from "@/i18n/navigation";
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

type AddBookStep = "choose" | "search";

type AddBookToSeriesDialogProps = {
  defaultPartNumber: number;
  onCloseAutoFocus?: (event: Event) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  seriesId: string;
};

type LinkNavigation = { preventDefault: () => void };

const choiceCardClass =
  "flex w-full cursor-pointer items-center gap-3 rounded-lg border border-border bg-card p-4 text-left transition-colors hover:border-accent-border focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none";

export function AddBookToSeriesDialog({
  defaultPartNumber,
  onCloseAutoFocus,
  onOpenChange,
  open,
  seriesId,
}: AddBookToSeriesDialogProps) {
  const t = useTranslations("series.addBookDialog");
  const router = useRouter();
  const [step, setStep] = useState<AddBookStep>("choose");
  const dialog = useFormDialog({
    onClose: () => {
      setStep("choose");
      onOpenChange(false);
    },
    open,
  });
  const isChoosing = step === "choose";

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={isChoosing ? t("chooseDescription") : t("description")}
      headerStart={
        isChoosing ? null : (
          <button
            className="inline-flex min-h-11 w-fit cursor-pointer items-center gap-1 text-xs text-muted-foreground hover:text-foreground disabled:pointer-events-none disabled:opacity-50 sm:min-h-0"
            disabled={dialog.frame.isBusy}
            onClick={() => setStep("choose")}
            type="button"
          >
            <UiIcon aria-hidden name="arrow-left" size={16} />
            {t("back")}
          </button>
        )
      }
      initialFocus={focusDialogContent}
      onCloseAutoFocus={onCloseAutoFocus}
      size="extended"
      title={isChoosing ? t("chooseTitle") : t("title")}
    >
      <AddBookForm
        {...dialog.form}
        defaultPartNumber={defaultPartNumber}
        onCreateBook={(href) => dialog.requestExit(() => router.push(href))}
        onSearch={() => setStep("search")}
        seriesId={seriesId}
        step={step}
      />
    </FormDialogFrame>
  );
}

function AddBookForm({
  defaultPartNumber,
  onCancel,
  onCreateBook,
  onDone,
  onDraftChange,
  onSearch,
  seriesId,
  step,
}: FormDialogControls & {
  defaultPartNumber: number;
  onCreateBook: (href: string) => void;
  onSearch: () => void;
  seriesId: string;
  step: AddBookStep;
}) {
  const t = useTranslations("series.addBookDialog");
  const tPicker = useTranslations("books.singlePicker");
  const tToast = useTranslations("series.toast");
  const tEditConflict = useTranslations("books.editConflict");

  const tRequired = useTranslations("common.form.required");

  const formRef = useRef<HTMLFormElement>(null);
  const labels = useBookPickerLabels();
  const {
    control,
    formState: { errors, submitCount },
    handleSubmit,
    setError,
  } = useForm<AddBookFormInput, unknown, AddBookFormValues>({
    defaultValues: { book: null, partNumber: defaultPartNumber },
    resolver: useLocalizedResolver(addBookFormSchema, {
      book: { invalid: tRequired("book"), required: tRequired("book") },
    }),
    shouldFocusError: false,
  });
  const selectedBook = useWatch({ control, name: "book" });
  const partNumber = useWatch({ control, name: "partNumber" }) ?? defaultPartNumber;
  const serverError = errors.root?.server?.message;

  const linkBook = useFreshBookEdit({
    id: selectedBook?.id ?? "",
    isAsShown: (fresh) => fresh.series === null,
  });
  const readFreshBook = useReadFreshBook();
  const queryClient = useQueryClient();
  const { isBusy, isUnresolved, notice, submit } = useSubmissionOutcome();

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: selectedBook !== null || partNumber !== defaultPartNumber,
    isPending: isBusy,
    isUnresolved,
  });
  useInvalidFieldFocus({ attempt: submitCount, containerRef: formRef, isBusy });

  const createHref = `/books/new?seriesId=${seriesId}&partNumber=${partNumber}`;

  function createBookInstead(event: LinkNavigation) {
    event.preventDefault();
    onCreateBook(createHref);
  }

  function noticeFor({ optionCount }: BrowsedOptions): ReactNode {
    if (optionCount > 0) return null;
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border px-4 py-8 text-center">
        <p className="text-sm font-medium text-ink">{t("empty")}</p>
        <p className="text-xs text-muted-foreground">{t("emptyHint")}</p>
        <Button asChild size="sm" variant="secondary">
          <Link href={createHref} onNavigate={createBookInstead}>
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
    void submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) reportLinkError(error);
        else toast.error(t("genericError"));
      },
      onSaved: ({ isMounted, result }) => {
        linkSavedToast({ toastId: toast.success(tToast("bookAdded")), write: result });
        if (isMounted) onDone();
      },
      refreshVerified: () =>
        bookChangeEffects.booksChanged(queryClient, {
          changes: ["edited", "seriesPlacementChanged"],
        }),
      verify: async () => (await readFreshBook(book.id)).series?.id === seriesId,
      write: () =>
        linkBook.mutateAsync({ bookType: "series_part", partNumber: chosenPartNumber, seriesId }),
    });
  });

  if (step === "choose") {
    return (
      <ChooseStep createHref={createHref} onNavigate={createBookInstead} onSearch={onSearch} />
    );
  }

  return (
    <FormDialogForm isBusy={isBusy} onSubmit={(event) => void onSubmit(event)} ref={formRef}>
      <FormDialogBody>
        <div className="flex flex-col gap-2">
          <FormFieldLabel
            htmlFor={SERIES_BOOK_FIELD.id}
            id={SERIES_BOOK_FIELD.labelId}
            requirement="required"
          >
            {tPicker("label")}
          </FormFieldLabel>
          <Controller
            control={control}
            name="book"
            render={({ field }) => (
              <BookSingleSelectPicker
                baseParams={{ bookType: BooksControllerListBookType.solo }}
                describedBy={errors.book?.message ? SERIES_BOOK_FIELD.errorId : undefined}
                disabled={isBusy}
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
          <FormFieldLabel htmlFor="add-book-part-number" requirement="optional">
            {t("partNumber")}
          </FormFieldLabel>
          <Controller
            control={control}
            name="partNumber"
            render={({ field }) => (
              <NumberStepper
                describedBy={errors.partNumber?.message ? "add-book-part-number-error" : undefined}
                id="add-book-part-number"
                invalid={errors.partNumber !== undefined}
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

        {serverError === undefined ? null : <FormBanner variant="error">{serverError}</FormBanner>}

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

function ChooseStep({
  createHref,
  onNavigate,
  onSearch,
}: {
  createHref: string;
  onNavigate: (event: LinkNavigation) => void;
  onSearch: () => void;
}) {
  const t = useTranslations("series.addBookDialog");

  return (
    <FormDialogBody className="gap-3">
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

      <Link className={choiceCardClass} href={createHref} onNavigate={onNavigate}>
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
    </FormDialogBody>
  );
}
