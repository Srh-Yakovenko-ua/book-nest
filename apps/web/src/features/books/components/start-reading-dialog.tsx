"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useProfileTimeZone } from "@/features/settings";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { focusFirstDialogField, keepFocusInDialogWhileDisabled } from "@/lib/dialog-initial-focus";
import { formatDate } from "@/lib/format";
import { todayIsoDay } from "@/lib/iso-day";
import { linkSavedToast } from "@/lib/recovery-feedback";

import { useReadFreshBook } from "../api/use-book";
import { useStartReadingFromQueue } from "../api/use-reading-queue";
import { isStaleQueueStart } from "../model/reading-queue-errors";

type StartReadingDialogProps = {
  book: null | StartReadingTarget;
  onOpenChange: (open: boolean) => void;
};

type StartReadingTarget = {
  id: string;
  title: string;
};

export function StartReadingDialog({ book, onOpenChange }: StartReadingDialogProps) {
  const [isSaving, setIsSaving] = useState(false);

  return (
    <Dialog onOpenChange={(next) => !isSaving && onOpenChange(next)} open={book !== null}>
      <DialogContent
        aria-busy={isSaving}
        className="sm:max-w-md"
        onOpenAutoFocus={(event) => {
          keepFocusInDialogWhileDisabled(event);
          focusFirstDialogField(event);
        }}
      >
        {book ? (
          <StartReadingForm
            book={book}
            onDone={() => onOpenChange(false)}
            onPendingChange={setIsSaving}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function StartReadingForm({
  book,
  onDone,
  onPendingChange,
}: {
  book: StartReadingTarget;
  onDone: () => void;
  onPendingChange: (isPending: boolean) => void;
}) {
  const t = useTranslations("readingQueue.start");
  const locale = useLocale();
  const today = todayIsoDay(useProfileTimeZone());
  const start = useStartReadingFromQueue();
  const readFreshBook = useReadFreshBook();
  const { isChecking, notice, submit } = useSubmissionOutcome();
  const [removeFromQueue, setRemoveFromQueue] = useState(true);
  const [isStale, setIsStale] = useState(false);

  function onConfirm() {
    onPendingChange(true);
    void submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted && isStaleQueueStart(error)) {
          setIsStale(true);
          return;
        }
        toast.error(t(isStaleQueueStart(error) ? "stale" : "error"));
      },
      onSaved: ({ isMounted, result }) => {
        linkSavedToast({ toastId: toast.success(t("successToast")), write: result });
        if (isMounted) onDone();
      },
      verify: async () => (await readFreshBook(book.id)).readingStatus === "reading",
      write: () =>
        start
          .mutateAsync({ bookId: book.id, removeFromQueue })
          .finally(() => onPendingChange(false)),
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle>{t("title")}</DialogTitle>
        <DialogDescription>{book.title}</DialogDescription>
      </DialogHeader>

      <p className="text-sm text-foreground">
        {t("description", { date: formatDate(today, locale) })}
      </p>

      <label className="flex cursor-pointer items-center gap-2.5" htmlFor="start-remove-from-queue">
        <Checkbox
          checked={removeFromQueue}
          id="start-remove-from-queue"
          onCheckedChange={(checked) => setRemoveFromQueue(checked === true)}
        />
        <span className="text-sm text-foreground">{t("removeLabel")}</span>
      </label>

      {removeFromQueue ? null : <p className="text-sm text-muted-foreground">{t("keepInQueue")}</p>}

      {isStale ? (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
          {t("stale")}
        </p>
      ) : null}

      <UnknownOutcomeNotice state={notice} />

      <DialogFooter>
        <Button disabled={start.isPending} onClick={onDone} type="button" variant="secondary">
          {t("cancel")}
        </Button>
        <Button
          disabled={start.isPending || isChecking || isStale}
          loading={start.isPending}
          onClick={onConfirm}
        >
          {start.isPending ? t("confirming") : t("confirm")}
        </Button>
      </DialogFooter>
    </div>
  );
}
