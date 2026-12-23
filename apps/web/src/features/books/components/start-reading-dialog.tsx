"use client";

import type { Nullable } from "@app/shared";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { FormBanner } from "@/components/form-banner";
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogForm,
  FormDialogFrame,
} from "@/components/form-dialog-frame";
import { Checkbox } from "@/components/ui/checkbox";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useProfileTimeZone } from "@/features/settings";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { formatDate } from "@/lib/format";
import { todayIsoDay } from "@/lib/iso-day";
import { linkSavedToast } from "@/lib/recovery-feedback";

import { useReadFreshBook } from "../api/use-book";
import { useReadingQueueSync, useStartReadingFromQueue } from "../api/use-reading-queue";
import { isStaleQueueStart } from "../model/reading-queue-errors";

const REMOVES_FROM_QUEUE_BY_DEFAULT = true;

type StartReadingDialogProps = {
  book: Nullable<StartReadingTarget>;
  onOpenChange: (open: boolean) => void;
};

type StartReadingTarget = {
  id: string;
  title: string;
};

export function StartReadingDialog({ book, onOpenChange }: StartReadingDialogProps) {
  const t = useTranslations("readingQueue.start");
  const open = book !== null;
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={book?.title ?? ""}
      size="extended"
      title={t("title")}
    >
      {book === null ? null : <StartReadingForm {...dialog.form} bookId={book.id} key={book.id} />}
    </FormDialogFrame>
  );
}

function StartReadingForm({
  bookId,
  onCancel,
  onDone,
  onDraftChange,
}: FormDialogControls & { bookId: string }) {
  const t = useTranslations("readingQueue.start");
  const locale = useLocale();
  const today = todayIsoDay(useProfileTimeZone());
  const start = useStartReadingFromQueue();
  const readFreshBook = useReadFreshBook();
  const syncQueue = useReadingQueueSync("readingChanged");
  const outcome = useSubmissionOutcome();
  const [removeFromQueue, setRemoveFromQueue] = useState(REMOVES_FROM_QUEUE_BY_DEFAULT);
  const [rejection, setRejection] = useState<Nullable<"error" | "stale">>(null);

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: removeFromQueue !== REMOVES_FROM_QUEUE_BY_DEFAULT,
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });

  function save() {
    if (outcome.isUnresolved) return;
    setRejection(null);
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        const reason = isStaleQueueStart(error) ? "stale" : "error";
        if (isMounted) setRejection(reason);
        else toast.error(t(reason));
      },
      onSaved: ({ isMounted, result }) => {
        linkSavedToast({ toastId: toast.success(t("successToast")), write: result });
        if (isMounted) onDone();
      },
      refreshVerified: () => syncQueue(),
      verify: async () => {
        const { isInReadingQueue, readingStatus } = await readFreshBook(bookId);
        return readingStatus === "reading" && !(removeFromQueue && isInReadingQueue);
      },
      write: () => start.mutateAsync({ bookId, removeFromQueue }),
    });
  }

  return (
    <FormDialogForm isBusy={outcome.isBusy} onSubmit={save}>
      <FormDialogBody>
        <p className="text-sm text-foreground">
          {t("description", { date: formatDate(today, locale) })}
        </p>

        <label
          className="flex cursor-pointer items-center gap-2.5"
          htmlFor="start-remove-from-queue"
        >
          <Checkbox
            checked={removeFromQueue}
            id="start-remove-from-queue"
            onCheckedChange={(checked) => setRemoveFromQueue(checked === true)}
          />
          <span className="text-sm text-foreground">{t("removeLabel")}</span>
        </label>

        {removeFromQueue ? null : (
          <p className="text-sm text-muted-foreground">{t("keepInQueue")}</p>
        )}

        {rejection === null ? null : <FormBanner variant="error">{t(rejection)}</FormBanner>}
        <UnknownOutcomeNotice state={outcome.notice} />
      </FormDialogBody>
      <FormDialogFooter
        isBusy={outcome.isBusy}
        isSubmitDisabled={rejection === "stale" || outcome.isUnresolved}
        onCancel={onCancel}
        submitLabel={t("confirm")}
      />
    </FormDialogForm>
  );
}
