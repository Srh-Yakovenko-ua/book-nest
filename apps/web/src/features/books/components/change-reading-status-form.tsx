"use client";

import type { BookView, Nullable, ReadingLossField, ReadingStatus } from "@app/shared";

import { isInProgressReadingStatus } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import type { FormDialogControls } from "@/hooks/use-form-dialog";

import { FormBanner } from "@/components/form-banner";
import { FormDialogBody, FormDialogFooter, FormDialogForm } from "@/components/form-dialog-frame";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useProfileTimeZone } from "@/features/settings";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { applyMappedFieldErrors } from "@/lib/api-errors";
import { todayIsoDay } from "@/lib/iso-day";

import type { ReadingFormIntent } from "../model/book-reading-action";
import type { ReadingStatusFormValues } from "../model/reading-status-form";
import type { ReadingLossConflict } from "./reading-loss-conflict-notice";

import { useReadFreshBook } from "../api/use-book";
import { useBookMutationSync } from "../api/use-book-mutation-sync";
import { useChangeReadingStatus } from "../api/use-reading-progress";
import { isQueueRemovedOnStatus } from "../model/book-reading-action";
import { unconfirmedReadingLosses } from "../model/reading-loss-conflict";
import {
  activeReadingFields,
  buildReadingStatusPayload,
  defaultReadingDate,
  hasReadingStatusChanges,
  initialReadingStatusValues,
  isReadingStatusDraftDirty,
  isReadingStatusSaved,
  moveReadingDraft,
  READING_FORM_LIMITS,
  readingFieldsFor,
  readingResetPlan,
  readingStatusChoice,
  readingValuesFor,
  savedReadingPage,
} from "../model/reading-status-form";
import { buildReadingStatusSchema } from "../model/reading-status-schema";
import { ReadingLossConflictNotice } from "./reading-loss-conflict-notice";
import { ReadingResetConsequences } from "./reading-reset-consequences";
import { ReadingStatusChoiceField } from "./reading-status-choice-field";
import { ReadingStatusFieldsSection } from "./reading-status-fields";

const SERVER_FIELDS = ["currentPage", "date", "impression", "note"] as const;

type ChangeReadingStatusFormProps = FormDialogControls & {
  book: BookView;
  intent: ReadingFormIntent;
  onSuccess?: () => void;
};

export function ChangeReadingStatusForm({
  book: currentBook,
  intent,
  onCancel,
  onDone,
  onDraftChange,
  onSuccess,
}: ChangeReadingStatusFormProps) {
  const t = useTranslations("books.details.reading");
  const tSubmit = useTranslations("books.details.reading.intentSubmit");
  const tForm = useTranslations("common.form");
  const change = useChangeReadingStatus();
  const readFreshBook = useReadFreshBook();
  const syncBook = useBookMutationSync("readingChanged");
  const outcome = useSubmissionOutcome();
  const formRef = useRef<HTMLFormElement>(null);
  const today = todayIsoDay(useProfileTimeZone());
  const shownTodayRef = useRef(today);
  const [initialValues] = useState(() =>
    initialReadingStatusValues({ book: currentBook, intent, today }),
  );
  const [opened, setOpened] = useState({ book: currentBook, status: initialValues.status });
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [conflict, setConflict] = useState<Nullable<ReadingLossConflict>>(null);
  const [isLaterInputLeft, setIsLaterInputLeft] = useState(false);
  const { book } = opened;
  const progress = book.readingProgress;
  const choice = readingStatusChoice(intent);

  const {
    clearErrors,
    control,
    formState: { errors, submitCount },
    getValues,
    handleSubmit,
    setError,
    setValue,
  } = useForm<ReadingStatusFormValues>({
    defaultValues: initialValues,
    mode: "onTouched",
    resolver: zodResolver(
      buildReadingStatusSchema({
        book,
        messages: {
          confirmLoss: t("statusDialog.reset.confirmRequired"),
          dateFuture: t("errors.dateFuture"),
          dateInvalid: t("errors.dateInvalid"),
          html: tForm("errors.html"),
          impressionMax: t("errors.impressionMax", { max: READING_FORM_LIMITS.impression }),
          noteMax: t("errors.noteMax", { max: READING_FORM_LIMITS.note }),
          pageOverTotal: t("errors.pageOverTotal", { total: book.pagesCount ?? "—" }),
        },
        today,
      }),
    ),
    shouldFocusError: false,
  });

  const [status, date, currentPage, rating, note, impression, resetPage] = useWatch({
    control,
    name: ["status", "date", "currentPage", "rating", "note", "impression", "resetPage"],
  });
  const values = { currentPage, date, impression, note, rating, resetPage, status };
  const resetPlan = readingResetPlan({ progress, status });
  const hasChanges = hasReadingStatusChanges({ book, today, values });
  const awaitsMode = choice === "resumeMode" && !isInProgressReadingStatus(status);
  const isRefreshPending = conflict !== null && conflict.phase !== "ready";

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: isReadingStatusDraftDirty({ book, openedStatus: opened.status, today, values }),
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });
  useInvalidFieldFocus({ attempt: submitCount, containerRef: formRef, isBusy: outcome.isBusy });

  useEffect(() => {
    const shownToday = shownTodayRef.current;
    shownTodayRef.current = today;
    if (shownToday === today) return;
    const chosen = getValues("status");
    const shownDate = defaultReadingDate({ book, status: chosen, today: shownToday });
    if (getValues("date") !== shownDate) return;
    setValue("date", defaultReadingDate({ book, status: chosen, today }));
  }, [book, getValues, setValue, today]);

  function moveDraft({
    after,
    before,
  }: {
    after: ReadingStatusFormValues;
    before: ReadingStatusFormValues;
  }) {
    const next = moveReadingDraft({ after, before, draft: getValues() });
    clearErrors();
    setValue("confirmLoss", next.confirmLoss);
    setValue("currentPage", next.currentPage);
    setValue("date", next.date);
    setValue("impression", next.impression);
    setValue("note", next.note);
    setValue("rating", next.rating);
    setValue("resetPage", next.resetPage);
    setValue("status", next.status);
  }

  function changeStatus(next: ReadingStatus) {
    if (conflict?.phase === "ready") setConflict(null);
    moveDraft({
      after: readingValuesFor({ book, status: next, today }),
      before: readingValuesFor({ book, status: getValues("status"), today }),
    });
  }

  async function refreshAfterConflict(losses: readonly ReadingLossField[]) {
    setConflict({ losses, phase: "loading" });
    try {
      const fresh = await readFreshBook(book.id);
      const chosen = getValues("status");
      moveDraft({
        after: readingValuesFor({ book: fresh, status: chosen, today }),
        before: readingValuesFor({ book, status: chosen, today }),
      });
      setOpened({ book: fresh, status: opened.status });
      setConflict({ losses, phase: "ready" });
    } catch {
      setConflict({ losses, phase: "failed" });
    }
  }

  function explainRejection(error: unknown) {
    const losses = unconfirmedReadingLosses(error);
    if (losses !== null) {
      void refreshAfterConflict(losses);
      return;
    }
    const active = activeReadingFields({ book, status: getValues("status") });
    const { isFullyHandled } = applyMappedFieldErrors<ReadingStatusFormValues>({
      error,
      form: { setError },
      targetOf: ({ field }) => {
        const path = SERVER_FIELDS.find((name) => name === field);
        if (path === undefined || !active[path]) return null;
        return { message: tForm("errors.invalidValue"), path };
      },
    });
    if (!isFullyHandled) setFormError(t("errors.generic"));
  }

  function save(sent: ReadingStatusFormValues) {
    if (outcome.isUnresolved) return;
    const payload = buildReadingStatusPayload({ book, values: sent });
    let verifiedBook: Nullable<BookView> = null;
    setConflict(null);
    setFormError(null);
    setIsLaterInputLeft(false);
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) explainRejection(error);
        else toast.error(t("errors.generic"));
      },
      onSaved: ({ hasLaterInput, isMounted, result }) => {
        if (!isMounted) {
          toast.success(tForm("changesSaved"));
          return;
        }
        const saved = result ?? verifiedBook;
        if (hasLaterInput && saved !== null) {
          moveDraft({
            after: readingValuesFor({ book: saved, status: getValues("status"), today }),
            before: sent,
          });
          setOpened({ book: saved, status: saved.readingStatus });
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
        return isReadingStatusSaved({ book: verifiedBook, payload });
      },
      write: () => change.mutateAsync({ id: book.id, payload }),
    });
  }

  return (
    <FormDialogForm
      isBusy={outcome.isBusy}
      onSubmit={(event) => void handleSubmit(save)(event)}
      ref={formRef}
    >
      <FormDialogBody>
        <ReadingStatusChoiceField
          choice={choice}
          onChange={changeStatus}
          savedPage={savedReadingPage(progress)}
          status={status}
        />

        {awaitsMode ? null : (
          <ReadingStatusFieldsSection
            control={control}
            errors={errors}
            fields={readingFieldsFor({ current: book.readingStatus, status })}
            pagesCount={book.pagesCount}
            status={status}
            today={today}
          />
        )}

        {conflict === null ? null : (
          <ReadingLossConflictNotice
            conflict={conflict}
            onRetry={() => void refreshAfterConflict(conflict.losses)}
            progress={progress}
          />
        )}

        {resetPlan === null ? null : (
          <ReadingResetConsequences control={control} errors={errors} plan={resetPlan} />
        )}

        {book.isInReadingQueue && isQueueRemovedOnStatus(status) ? (
          <p className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-foreground">
            {t("statusDialog.queueRemoval")}
          </p>
        ) : null}

        {book.isInReadingQueue && intent === "start" ? (
          <p className="text-sm text-muted-foreground">{t("statusDialog.queueKept")}</p>
        ) : null}

        {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
        {isLaterInputLeft ? <FormBanner variant="success">{tForm("laterInput")}</FormBanner> : null}
        <UnknownOutcomeNotice state={outcome.notice} />
      </FormDialogBody>
      <FormDialogFooter
        hint={hasChanges || awaitsMode ? undefined : tForm("noChanges")}
        isBusy={outcome.isBusy}
        isSubmitDisabled={!hasChanges || awaitsMode || isRefreshPending || outcome.isUnresolved}
        onCancel={onCancel}
        submitLabel={tSubmit(intent)}
      />
    </FormDialogForm>
  );
}
