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
import { useProfileTimeZone } from "@/features/settings";
import { focusFirstDialogField } from "@/lib/dialog-initial-focus";
import { formatDate } from "@/lib/format";
import { todayIsoDay } from "@/lib/iso-day";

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
  return (
    <Dialog onOpenChange={onOpenChange} open={book !== null}>
      <DialogContent className="sm:max-w-md" onOpenAutoFocus={focusFirstDialogField}>
        {book ? <StartReadingForm book={book} onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function StartReadingForm({ book, onDone }: { book: StartReadingTarget; onDone: () => void }) {
  const t = useTranslations("readingQueue.start");
  const locale = useLocale();
  const today = todayIsoDay(useProfileTimeZone());
  const start = useStartReadingFromQueue();
  const [removeFromQueue, setRemoveFromQueue] = useState(true);
  const [isStale, setIsStale] = useState(false);

  function onConfirm() {
    start.mutate(
      { bookId: book.id, removeFromQueue },
      {
        onError: (error) => {
          if (isStaleQueueStart(error)) {
            setIsStale(true);
            return;
          }
          toast.error(t("error"));
        },
        onSuccess: () => {
          toast.success(t("successToast"));
          onDone();
        },
      },
    );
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

      <DialogFooter>
        <Button disabled={start.isPending} onClick={onDone} type="button" variant="secondary">
          {t("cancel")}
        </Button>
        <Button disabled={start.isPending || isStale} loading={start.isPending} onClick={onConfirm}>
          {start.isPending ? t("confirming") : t("confirm")}
        </Button>
      </DialogFooter>
    </div>
  );
}
