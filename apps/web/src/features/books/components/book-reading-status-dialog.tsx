"use client";

import type { ReadingStatus } from "@app/shared";

import { ReadingStatusSchema } from "@app/shared";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";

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
import { useProfileTimeZone } from "@/features/settings";
import { readingStatuses } from "@/lib/book-status";
import { focusDialogContent } from "@/lib/dialog-initial-focus";
import { formatDate } from "@/lib/format";
import { todayIsoDay } from "@/lib/iso-day";

import { StatusChipGroup } from "./status-chip-group";

const READING_STATUS_VALUES = ReadingStatusSchema.options;
const DEFAULT_READING_STATUS: ReadingStatus = "reading";

type BookReadingStatusDialogProps = {
  bookCount: number;
  onConfirm: (readingStatus: ReadingStatus) => Promise<void>;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function BookReadingStatusDialog({
  bookCount,
  onConfirm,
  onOpenChange,
  open,
}: BookReadingStatusDialogProps) {
  const t = useTranslations("books.library.readingStatusDialog");
  const tOptions = useTranslations("books.readingStatus.options");
  const locale = useLocale();
  const today = todayIsoDay(useProfileTimeZone());
  const [value, setValue] = useState<ReadingStatus>(DEFAULT_READING_STATUS);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const inFlight = useRef(false);
  const [wasOpen, setWasOpen] = useState(open);

  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) setValue(DEFAULT_READING_STATUS);
  }

  async function handleConfirm() {
    if (inFlight.current) return;
    inFlight.current = true;
    setIsSubmitting(true);
    try {
      await onConfirm(value);
      onOpenChange(false);
    } catch {
      return;
    } finally {
      inFlight.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog onOpenChange={(next) => !isSubmitting && onOpenChange(next)} open={open}>
      <DialogContent
        aria-busy={isSubmitting}
        className="sm:max-w-md"
        onOpenAutoFocus={focusDialogContent}
      >
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description", { count: bookCount })}</DialogDescription>
        </DialogHeader>
        <StatusChipGroup
          label={t("title")}
          onValueChange={(next) => {
            const match = READING_STATUS_VALUES.find((status) => status === next);
            if (match) setValue(match);
          }}
          options={readingStatuses.map((entry) => ({
            icon: <UiIcon name={entry.icon} size={16} />,
            label: tOptions(entry.value),
            value: entry.value,
          }))}
          value={value}
        />
        <p className="text-sm text-foreground">{t("date", { date: formatDate(today, locale) })}</p>
        <p className="text-sm text-muted-foreground">{t("skipped")}</p>
        <DialogFooter>
          <Button disabled={isSubmitting} onClick={() => onOpenChange(false)} variant="secondary">
            {t("cancel")}
          </Button>
          <Button
            disabled={isSubmitting}
            loading={isSubmitting}
            onClick={() => void handleConfirm()}
          >
            {t("confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
