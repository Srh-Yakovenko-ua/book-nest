"use client";

import type { BookView, ReadingStatus } from "@app/shared";
import type { FormEvent } from "react";

import { isInProgressReadingStatus } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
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
import { focusFirstDialogField } from "@/lib/dialog-initial-focus";
import { ApiError } from "@/lib/http-client";
import { todayIsoDay } from "@/lib/iso-day";

import type { ReadingFormIntent } from "../model/book-reading-action";
import type { ReadingStatusFormValues } from "../model/reading-status-form";

import { useChangeReadingStatus } from "../api/use-reading-progress";
import { isQueueRemovedOnStatus } from "../model/book-reading-action";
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
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
  open: boolean;
};

type SubmitOutcome = "failed" | "idle" | "stale";

export function ChangeReadingStatusDialog({
  book,
  intent = "editStatus",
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
          onOpenAutoFocus={focusFirstDialogField}
          ref={contentRef}
        >
          {open ? (
            <ChangeStatusForm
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
}: {
  book: BookView;
  intent: ReadingFormIntent;
  onCancel: () => void;
  onDone: () => void;
  onDraftChange: (draft: CloseGuardDraft) => void;
}) {
  const t = useTranslations("books.details.reading");
  const tIntents = useTranslations("books.details.reading.intents");
  const tSubmit = useTranslations("books.details.reading.intentSubmit");
  const tActions = useTranslations("books.actions");
  const change = useChangeReadingStatus();
  const [snapshot] = useState(book);
  const [outcome, setOutcome] = useState<SubmitOutcome>("idle");
  const inFlight = useRef(false);
  const today = todayIsoDay(useProfileTimeZone());
  const choice = readingStatusChoice(intent);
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
  const isStale = outcome === "stale";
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

  const submit = handleSubmit(async (values) => {
    setOutcome("idle");
    try {
      await change.mutateAsync({
        id: snapshot.id,
        payload: buildReadingStatusPayload({ book: snapshot, values }),
      });
      onDone();
    } catch (error) {
      setOutcome(error instanceof ApiError && error.status === 409 ? "stale" : "failed");
    }
  });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || isStale) return;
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

      {outcome === "idle" ? null : (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
          {isStale ? t("statusDialog.contextChanged") : t("errors.generic")}
        </p>
      )}

      <DialogFooter>
        <Button disabled={change.isPending} onClick={onCancel} type="button" variant="secondary">
          {tActions("cancel")}
        </Button>
        <Button
          disabled={!hasChanges || change.isPending || isStale}
          loading={change.isPending}
          type="submit"
        >
          {change.isPending ? t("statusDialog.saving") : tSubmit(intent)}
        </Button>
      </DialogFooter>
    </form>
  );
}
