"use client";

import type { BookView, Nullable } from "@app/shared";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import type { FormDialogControls } from "@/hooks/use-form-dialog";

import { DateField } from "@/components/date-field";
import { DiscardChangesDialog } from "@/components/discard-changes-dialog";
import { FormBanner } from "@/components/form-banner";
import { FormDialogBody, FormDialogFooter, FormDialogForm } from "@/components/form-dialog-frame";
import { FormFieldLabel } from "@/components/form-field-label";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldError } from "@/components/ui/field-error";
import { Label } from "@/components/ui/label";
import { NumberStepper } from "@/components/ui/number-stepper";
import { Rating } from "@/components/ui/rating";
import { Textarea } from "@/components/ui/textarea";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useProfileTimeZone } from "@/features/settings";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";
import { todayIsoDay } from "@/lib/iso-day";

import type {
  OpenedProgress,
  ProgressWrite,
  UpdateProgressValues,
} from "../model/update-progress-form";

import { useReadFreshBook } from "../api/use-book";
import { useBookMutationSync } from "../api/use-book-mutation-sync";
import { useChangeReadingStatus, useUpdateReadingProgress } from "../api/use-reading-progress";
import { READING_CURRENT_PAGE_CEILING } from "../model/reading-progress";
import { editedReadingReview, READING_FORM_LIMITS } from "../model/reading-status-form";
import {
  buildUpdateProgressSchema,
  isProgressDraftDirty,
  isProgressSaved,
  progressWriteOf,
  savedProgressPage,
} from "../model/update-progress-form";

type UpdateReadingProgressFormProps = FormDialogControls & {
  book: BookView;
  onSuccess?: () => void;
};

export function UpdateReadingProgressForm({
  book: currentBook,
  onCancel,
  onDone,
  onDraftChange,
  onSuccess,
}: UpdateReadingProgressFormProps) {
  const t = useTranslations("books.details.reading");
  const tFields = useTranslations("books.readingStatus.fields");
  const tCommon = useTranslations("common");
  const tForm = useTranslations("common.form");
  const tConflict = useTranslations("books.editConflict");
  const update = useUpdateReadingProgress();
  const change = useChangeReadingStatus();
  const readFreshBook = useReadFreshBook();
  const syncBook = useBookMutationSync("readingChanged");
  const outcome = useSubmissionOutcome();
  const formRef = useRef<HTMLFormElement>(null);
  const pageFieldRef = useRef<HTMLDivElement>(null);
  const today = todayIsoDay(useProfileTimeZone());
  const [opened, setOpened] = useState<OpenedProgress>({ book: currentBook, date: null });
  const [refocusCount, setRefocusCount] = useState(0);
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [checkedPage, setCheckedPage] = useState<Nullable<number>>(null);
  const [isLaterInputLeft, setIsLaterInputLeft] = useState(false);
  const [isLeavingFinish, setIsLeavingFinish] = useState(false);
  const { book } = opened;
  const { pagesCount } = book;
  const savedPage = savedProgressPage(book);
  const pageBeforeFinishRef = useRef(savedPage);

  const {
    clearErrors,
    control,
    formState: { errors, submitCount },
    getFieldState,
    getValues,
    handleSubmit,
    resetField,
    setError,
    setValue,
  } = useForm<UpdateProgressValues>({
    defaultValues: {
      currentPage: savedPage,
      impression: book.readingProgress?.impression ?? "",
      markAsFinished: false,
      rating: book.readingProgress?.rating ?? 0,
      updateDate: today,
    },
    mode: "onTouched",
    resolver: zodResolver(
      buildUpdateProgressSchema({
        messages: {
          dateFuture: t("errors.dateFuture"),
          dateInvalid: t("errors.dateInvalid"),
          html: tForm("errors.html"),
          impressionMax: t("errors.impressionMax", { max: READING_FORM_LIMITS.impression }),
          pageBelowSaved: t("errors.pageBelowSaved", { saved: savedPage }),
          pageOverTotal: t("errors.pageOverTotal", {
            total: pagesCount ?? READING_CURRENT_PAGE_CEILING,
          }),
        },
        pagesCount,
        savedPage,
        today,
      }),
    ),
    shouldFocusError: false,
  });

  const [currentPage, impression, markAsFinished, rating, updateDate] = useWatch({
    control,
    name: ["currentPage", "impression", "markAsFinished", "rating", "updateDate"],
  });
  const values = { currentPage, impression, markAsFinished, rating, updateDate };
  const isUnchanged = isProgressSaved({ book, write: progressWriteOf({ book, values }) });
  const pagesSince = currentPage - savedPage;

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: isProgressDraftDirty({ opened, today, values }),
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });
  useInvalidFieldFocus({
    attempt: submitCount + refocusCount,
    containerRef: formRef,
    isBusy: outcome.isBusy,
  });

  useEffect(() => {
    if (getFieldState("updateDate").isDirty || getValues("updateDate") === today) return;
    resetField("updateDate", { defaultValue: today });
  }, [getFieldState, getValues, resetField, today]);

  function syncFinishWithPage(page: number) {
    if (pagesCount === null) return;
    const isLastPage = page === pagesCount;
    if (isLastPage) {
      pageBeforeFinishRef.current = page;
      if (pageFieldRef.current?.contains(document.activeElement)) focusFinishToggle();
    }
    setValue("markAsFinished", isLastPage);
  }

  function finish(lastPage: number) {
    pageBeforeFinishRef.current = getValues("currentPage");
    clearErrors("currentPage");
    setValue("markAsFinished", true);
    setValue("currentPage", lastPage);
  }

  function leaveFinish() {
    clearErrors("impression");
    setValue("markAsFinished", false);
    setValue("currentPage", pageBeforeFinishRef.current);
    setValue("impression", book.readingProgress?.impression ?? "");
    setValue("rating", book.readingProgress?.rating ?? 0);
  }

  function requestLeaveFinish() {
    const edited = editedReadingReview({ book, values: getValues() });
    if (edited.impression || edited.rating) setIsLeavingFinish(true);
    else leaveFinish();
  }

  function currentProgressText({ enteredPage, page }: { enteredPage: number; page: number }) {
    const value = `${tConflict("currentValue")}: ${t("pagesOnly", { current: page })}`;
    return page > enteredPage ? `${t("errors.progressOutdated")} ${value}` : value;
  }

  async function explainRejection({ enteredPage, error }: { enteredPage: number; error: unknown }) {
    const fresh = isApiErrorStatus(error, HTTP_STATUS.unprocessableEntity)
      ? await readFreshBook(book.id).catch(() => null)
      : null;
    const freshPage = fresh === null ? enteredPage : savedProgressPage(fresh);
    const freshTotal = fresh?.pagesCount ?? null;
    if (freshTotal !== null && enteredPage > freshTotal) {
      setError("currentPage", {
        message: t("errors.pageOverTotal", { total: freshTotal }),
        type: "server",
      });
      setRefocusCount((count) => count + 1);
      return;
    }
    setFormError(
      freshPage > enteredPage
        ? currentProgressText({ enteredPage, page: freshPage })
        : t("errors.generic"),
    );
  }

  function send({ kind, payload }: ProgressWrite): Promise<BookView> {
    if (kind === "finish") return change.mutateAsync({ id: book.id, payload });
    return update.mutateAsync({ id: book.id, payload });
  }

  function save(sent: UpdateProgressValues) {
    if (outcome.isUnresolved) return;
    const write = progressWriteOf({ book, values: sent });
    let verifiedBook: Nullable<BookView> = null;
    setCheckedPage(null);
    setFormError(null);
    setIsLaterInputLeft(false);
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) void explainRejection({ enteredPage: sent.currentPage, error });
        else toast.error(t("errors.generic"));
      },
      onSaved: ({ hasLaterInput, isMounted, result }) => {
        if (!isMounted) {
          toast.success(tForm("changesSaved"));
          return;
        }
        const saved = result ?? verifiedBook;
        if (hasLaterInput && saved !== null) {
          setOpened({ book: saved, date: sent.updateDate });
          setIsLaterInputLeft(true);
          return;
        }
        onSuccess?.();
        onDone();
      },
      readInput: () => getValues(),
      refreshVerified: () => syncBook(book),
      verify: async () => {
        verifiedBook = await readFreshBook(book.id);
        setCheckedPage(savedProgressPage(verifiedBook));
        return isProgressSaved({ book: verifiedBook, write });
      },
      write: () => send(write),
    });
  }

  return (
    <>
      <FormDialogForm
        isBusy={outcome.isBusy}
        onSubmit={(event) => void handleSubmit(save)(event)}
        ref={formRef}
      >
        <FormDialogBody>
          <div className="flex flex-col gap-2" ref={pageFieldRef}>
            <Label htmlFor="update-current-page">{tFields("currentPage")}</Label>
            <Controller
              control={control}
              name="currentPage"
              render={({ field }) => (
                <NumberStepper
                  ariaLabel={tFields("currentPage")}
                  decrementLabel={tCommon("decrement")}
                  describedBy={errors.currentPage ? "update-current-page-error" : undefined}
                  disabled={markAsFinished}
                  id="update-current-page"
                  incrementLabel={tCommon("increment")}
                  invalid={errors.currentPage !== undefined}
                  max={READING_CURRENT_PAGE_CEILING}
                  min={0}
                  onValueChange={(page) => {
                    field.onChange(page);
                    syncFinishWithPage(page);
                  }}
                  size="sm"
                  suffix={pagesCount === null ? undefined : `/ ${pagesCount}`}
                  value={field.value}
                />
              )}
            />
            <FieldError error={errors.currentPage} id="update-current-page-error" />
            {pagesSince > 0 && errors.currentPage === undefined ? (
              <p className="text-xs text-primary tabular-nums">
                {t("updateDialog.pagesSince", { count: pagesSince })}
              </p>
            ) : null}
          </div>

          {pagesCount === null ? null : (
            <label className="flex cursor-pointer items-center gap-2.5" htmlFor="update-finished">
              <Checkbox
                checked={markAsFinished}
                id="update-finished"
                onCheckedChange={(checked) => {
                  if (checked === true) finish(pagesCount);
                  else requestLeaveFinish();
                }}
              />
              <span className="text-sm text-foreground">{t("updateDialog.markAsFinished")}</span>
            </label>
          )}

          {markAsFinished ? (
            <>
              <div className="flex flex-col gap-2">
                <Label>{tFields("rating")}</Label>
                <Controller
                  control={control}
                  name="rating"
                  render={({ field }) => (
                    <Rating
                      label={tFields("rating")}
                      max={READING_FORM_LIMITS.rating}
                      onValueChange={(next) =>
                        field.onChange(Math.max(0, Math.min(READING_FORM_LIMITS.rating, next)))
                      }
                      size="lg"
                      value={field.value}
                      valueText={(value, max) => tCommon("ratingValueText", { max, value })}
                    />
                  )}
                />
              </div>

              <div className="flex flex-col gap-2">
                <FormFieldLabel htmlFor="update-impression" requirement="optional">
                  {tFields("impression")}
                </FormFieldLabel>
                <Controller
                  control={control}
                  name="impression"
                  render={({ field }) => (
                    <Textarea
                      aria-describedby={
                        errors.impression
                          ? "update-impression-error update-impression-counter"
                          : "update-impression-counter"
                      }
                      aria-invalid={errors.impression !== undefined}
                      id="update-impression"
                      maxLength={READING_FORM_LIMITS.impression}
                      onChange={field.onChange}
                      placeholder={tFields("impressionPlaceholder")}
                      value={field.value}
                    />
                  )}
                />
                <div className="flex items-center justify-between gap-2">
                  <FieldError error={errors.impression} id="update-impression-error" />
                  <span
                    className="ml-auto text-xs text-muted-foreground tabular-nums"
                    id="update-impression-counter"
                  >
                    {impression.length}/{READING_FORM_LIMITS.impression}
                  </span>
                </div>
              </div>
            </>
          ) : null}

          <div className="flex flex-col gap-2">
            <FormFieldLabel htmlFor="update-date" requirement="required">
              {t("updateDialog.updateDate")}
            </FormFieldLabel>
            <Controller
              control={control}
              name="updateDate"
              render={({ field }) => (
                <DateField
                  ariaLabel={t("updateDialog.updateDate")}
                  className="h-10 max-sm:h-11"
                  describedBy={errors.updateDate ? "update-date-error" : undefined}
                  id="update-date"
                  invalid={errors.updateDate !== undefined}
                  onChange={(next) => field.onChange(next ?? "")}
                  required
                  today={today}
                  value={field.value}
                />
              )}
            />
            <FieldError error={errors.updateDate} id="update-date-error" />
          </div>

          {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
          {isLaterInputLeft ? (
            <FormBanner variant="success">{tForm("laterInput")}</FormBanner>
          ) : null}
          <UnknownOutcomeNotice state={outcome.notice}>
            {checkedPage === null ? null : (
              <p>{currentProgressText({ enteredPage: currentPage, page: checkedPage })}</p>
            )}
          </UnknownOutcomeNotice>
        </FormDialogBody>
        <FormDialogFooter
          hint={isUnchanged ? tForm("noChanges") : undefined}
          isBusy={outcome.isBusy}
          isSubmitDisabled={isUnchanged || outcome.isUnresolved}
          onCancel={onCancel}
          submitLabel={tForm("save")}
        />
      </FormDialogForm>

      <DiscardChangesDialog
        cancelLabel={tForm("branch.cancel")}
        confirmLabel={tForm("branch.confirm")}
        description={tForm("branch.option.description")}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          focusFinishToggle();
        }}
        onConfirm={leaveFinish}
        onOpenChange={setIsLeavingFinish}
        open={isLeavingFinish}
        title={tForm("branch.option.title")}
      />
    </>
  );
}

function focusFinishToggle() {
  document.getElementById("update-finished")?.focus();
}
