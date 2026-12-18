"use client";

import type { BookView, Nullable, ReadingLossField, ReadingStatus } from "@app/shared";
import type { FormEvent } from "react";

import { isInProgressReadingStatus } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";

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
import { useProfileTimeZone } from "@/features/settings";
import {
  CLEAN_CLOSE_GUARD_DRAFT,
  type CloseGuardDraft,
  useCloseGuard,
} from "@/hooks/use-close-guard";
import { focusFirstDialogField, keepFocusInDialogWhileDisabled } from "@/lib/dialog-initial-focus";
import { todayIsoDay } from "@/lib/iso-day";

import type { ReadingFormIntent } from "../model/book-reading-action";
import type { ReadingStatusFormValues } from "../model/reading-status-form";

import { useBook } from "../api/use-book";
import { useChangeReadingStatus } from "../api/use-reading-progress";
import { isQueueRemovedOnStatus } from "../model/book-reading-action";
import { unconfirmedReadingLosses } from "../model/reading-loss-conflict";
import {
  buildReadingStatusPayload,
  defaultReadingDate,
  defaultReadingNote,
  defaultReadingPage,
  hasReadingStatusChanges,
  initialReadingStatusValues,
  READING_FORM_LIMITS,
  readingFieldsFor,
  readingResetPlan,
  readingStatusChoice,
  savedReadingPage,
} from "../model/reading-status-form";
import { buildReadingStatusSchema } from "../model/reading-status-schema";
import { ReadingResetConsequences } from "./reading-reset-consequences";
import { ReadingStatusChoiceField } from "./reading-status-choice-field";
import { ReadingStatusFieldsSection } from "./reading-status-fields";

type ChangeReadingStatusDialogProps = {
  book: BookView;
  intent?: ReadingFormIntent;
  onCloseAutoFocus?: (event: Event) => void;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
  open: boolean;
};

type ChangeStatusFormProps = {
  book: BookView;
  intent: ReadingFormIntent;
  onCancel: () => void;
  onDone: () => void;
  onDraftChange: (draft: CloseGuardDraft) => void;
};

type ReadingLossRefresh = {
  book: BookView;
  losses: ReadingLossField[];
};

type SubmitOutcome =
  { kind: "conflict"; losses: ReadingLossField[] } | { kind: "failed" } | { kind: "idle" };

export function ChangeReadingStatusDialog({
  book,
  intent = "editStatus",
  onCloseAutoFocus,
  onOpenChange,
  onSuccess,
  open,
}: ChangeReadingStatusDialogProps) {
  const [draft, setDraft] = useState<CloseGuardDraft>(CLEAN_CLOSE_GUARD_DRAFT);
  const contentRef = useRef<HTMLDivElement>(null);
  const guard = useCloseGuard({
    focusFallback: () => contentRef.current?.focus(),
    isDirty: draft.isDirty,
    isOpen: open,
    isPending: draft.isPending,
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
          className="sm:max-w-md"
          onCloseAutoFocus={onCloseAutoFocus}
          onOpenAutoFocus={(event) => {
            keepFocusInDialogWhileDisabled(event);
            focusFirstDialogField(event);
          }}
          ref={contentRef}
        >
          {open ? (
            <RefreshableChangeStatusForm
              book={book}
              intent={intent}
              key={`${book.id}:${intent}`}
              onCancel={guard.requestClose}
              onDone={() => {
                onSuccess?.();
                onOpenChange(false);
              }}
              onDraftChange={setDraft}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <DiscardChangesDialog {...guard.discardDialog} />
    </>
  );
}

function ChangeStatusForm({
  book,
  intent,
  onCancel,
  onDone,
  onDraftChange,
  onRefresh,
  refreshedLosses,
}: ChangeStatusFormProps & {
  onRefresh: (refresh: ReadingLossRefresh) => void;
  refreshedLosses: Nullable<ReadingLossField[]>;
}) {
  const t = useTranslations("books.details.reading");
  const tIntents = useTranslations("books.details.reading.intents");
  const tSubmit = useTranslations("books.details.reading.intentSubmit");
  const tActions = useTranslations("books.actions");
  const format = useFormatter();
  const change = useChangeReadingStatus();
  const [snapshot] = useState(book);
  const [outcome, setOutcome] = useState<SubmitOutcome>({ kind: "idle" });
  const inFlight = useRef(false);
  const refreshedNoticeRef = useRef<HTMLParagraphElement>(null);
  const today = todayIsoDay(useProfileTimeZone());
  const choice = readingStatusChoice(intent);

  useEffect(() => {
    refreshedNoticeRef.current?.focus({ preventScroll: true });
  }, []);
  const progress = snapshot.readingProgress;
  const [defaultValues] = useState(() =>
    initialReadingStatusValues({ book: snapshot, intent, today }),
  );

  const {
    clearErrors,
    control,
    formState: { errors, isDirty },
    getFieldState,
    getValues,
    handleSubmit,
    resetField,
    setValue,
  } = useForm<ReadingStatusFormValues>({
    defaultValues,
    mode: "onTouched",
    resolver: zodResolver(
      buildReadingStatusSchema({
        messages: {
          confirmLoss: t("statusDialog.reset.confirmRequired"),
          dateFuture: t("errors.dateFuture"),
          dateInvalid: t("errors.dateInvalid"),
          impressionMax: t("errors.impressionMax", { max: READING_FORM_LIMITS.impression }),
          noteMax: t("errors.noteMax", { max: READING_FORM_LIMITS.note }),
          pageOverTotal: t("errors.pageOverTotal", { total: snapshot.pagesCount ?? "—" }),
        },
        progress,
        today,
      }),
    ),
  });

  const [status, date, currentPage, rating, note, impression, resetPage] = useWatch({
    control,
    name: ["status", "date", "currentPage", "rating", "note", "impression", "resetPage"],
  });
  const fields = readingFieldsFor({ current: snapshot.readingStatus, status });
  const resetPlan = readingResetPlan({ progress, status });
  const hasChanges = hasReadingStatusChanges({
    book: snapshot,
    today,
    values: { currentPage, date, impression, note, rating, resetPage, status },
  });
  const isConflict = outcome.kind === "conflict";
  const awaitsMode = choice === "resumeMode" && !isInProgressReadingStatus(status);

  useEffect(() => {
    onDraftChange({ isDirty, isPending: change.isPending });
  }, [change.isPending, isDirty, onDraftChange]);

  useEffect(() => {
    if (getFieldState("date").isDirty) return;
    const next = defaultReadingDate({ book: snapshot, status: getValues("status"), today });
    if (getValues("date") !== next) resetField("date", { defaultValue: next });
  }, [getFieldState, getValues, resetField, snapshot, today]);

  function changeStatus(next: ReadingStatus) {
    setValue("status", next, { shouldDirty: true });
    setValue("confirmLoss", false);
    clearErrors("confirmLoss");
    if (!getFieldState("date").isDirty) {
      setValue("date", defaultReadingDate({ book: snapshot, status: next, today }));
    }
    if (!getFieldState("note").isDirty) {
      setValue("note", defaultReadingNote({ book: snapshot, status: next }));
    }
    if (!getFieldState("currentPage").isDirty) {
      setValue("currentPage", defaultReadingPage({ book: snapshot, status: next }));
    }
  }

  function lossList(losses: readonly ReadingLossField[]): string {
    return format.list(
      losses.map((field) => t(`statusDialog.conflict.fields.${field}`)),
      { type: "conjunction" },
    );
  }

  const submit = handleSubmit(async (values) => {
    setOutcome({ kind: "idle" });
    try {
      await change.mutateAsync({
        id: snapshot.id,
        payload: buildReadingStatusPayload({ book: snapshot, values }),
      });
      onDone();
    } catch (error) {
      const losses = unconfirmedReadingLosses(error);
      if (losses === null) {
        setOutcome({ kind: "failed" });
        return;
      }
      setValue("confirmLoss", false);
      clearErrors("confirmLoss");
      setOutcome({ kind: "conflict", losses });
    }
  });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || isConflict) return;
    inFlight.current = true;
    void submit(event).finally(() => {
      inFlight.current = false;
    });
  }

  return (
    <form
      aria-busy={change.isPending}
      className="flex flex-col gap-5"
      noValidate
      onSubmit={onSubmit}
    >
      <DialogHeader>
        <DialogTitle>{tIntents(intent)}</DialogTitle>
        <DialogDescription>{snapshot.title}</DialogDescription>
      </DialogHeader>

      {refreshedLosses === null ? null : (
        <p
          className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-foreground"
          ref={refreshedNoticeRef}
          role="status"
          tabIndex={-1}
        >
          {t("statusDialog.conflict.refreshed", { fields: lossList(refreshedLosses) })}
        </p>
      )}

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
          fields={fields}
          pagesCount={snapshot.pagesCount}
          status={status}
          today={today}
        />
      )}

      {resetPlan === null ? null : (
        <ReadingResetConsequences control={control} errors={errors} plan={resetPlan} />
      )}

      {snapshot.isInReadingQueue && isQueueRemovedOnStatus(status) ? (
        <p className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-foreground">
          {t("statusDialog.queueRemoval")}
        </p>
      ) : null}

      {snapshot.isInReadingQueue && intent === "start" ? (
        <p className="text-sm text-muted-foreground">{t("statusDialog.queueKept")}</p>
      ) : null}

      {outcome.kind === "failed" ? (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
          {t("errors.generic")}
        </p>
      ) : null}

      {outcome.kind === "conflict" ? (
        <ReadingLossConflict
          bookId={snapshot.id}
          lossList={lossList(outcome.losses)}
          onRefresh={(current) => onRefresh({ book: current, losses: outcome.losses })}
        />
      ) : null}

      <DialogFooter>
        <Button disabled={change.isPending} onClick={onCancel} type="button" variant="secondary">
          {tActions("cancel")}
        </Button>
        <Button
          disabled={!hasChanges || change.isPending || isConflict}
          loading={change.isPending}
          type="submit"
        >
          {change.isPending ? t("statusDialog.saving") : tSubmit(intent)}
        </Button>
      </DialogFooter>
    </form>
  );
}

function ReadingLossConflict({
  bookId,
  lossList,
  onRefresh,
}: {
  bookId: string;
  lossList: string;
  onRefresh: (current: BookView) => void;
}) {
  const t = useTranslations("books.details.reading.statusDialog");
  const current = useBook(bookId, { refetchOnMount: "always" });
  const fresh =
    current.isSuccess && current.isFetchedAfterMount && !current.isFetching
      ? current.data
      : undefined;
  const reloadFailed = current.isError && !current.isFetching;

  return (
    <div className="flex flex-col items-start gap-3 rounded-md bg-destructive/10 px-3 py-2">
      <p className="text-sm text-destructive" role="alert">
        {t("conflict.description", { fields: lossList })}
      </p>
      {reloadFailed ? (
        <p className="text-sm text-destructive" role="alert">
          {t("contextChanged")}
        </p>
      ) : (
        <Button
          disabled={fresh === undefined}
          loading={current.isFetching}
          onClick={() => {
            if (fresh !== undefined) onRefresh(fresh);
          }}
          size="sm"
          type="button"
          variant="secondary"
        >
          {t("conflict.refresh")}
        </Button>
      )}
    </div>
  );
}

function RefreshableChangeStatusForm({ book, ...formProps }: ChangeStatusFormProps) {
  const [refresh, setRefresh] = useState<Nullable<ReadingLossRefresh & { revision: number }>>(null);

  return (
    <ChangeStatusForm
      {...formProps}
      book={refresh?.book ?? book}
      key={refresh?.revision ?? 0}
      onRefresh={(next) => {
        if (next.book.id !== book.id) return;
        setRefresh((previous) => ({ ...next, revision: (previous?.revision ?? 0) + 1 }));
      }}
      refreshedLosses={refresh?.losses ?? null}
    />
  );
}
