"use client";

import type { ReadingStatus } from "@app/shared";

import { ReadingStatusSchema } from "@app/shared";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";

import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogForm,
  FormDialogFrame,
} from "@/components/form-dialog-frame";
import { UiIcon } from "@/components/icons";
import { useProfileTimeZone } from "@/features/settings";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { readingStatuses } from "@/lib/book-status";
import { formatDate } from "@/lib/format";
import { todayIsoDay } from "@/lib/iso-day";

import { StatusChipGroup } from "./status-chip-group";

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
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={t("description", { count: bookCount })}
      size="extended"
      title={t("title")}
    >
      <BookReadingStatusForm {...dialog.form} onConfirm={onConfirm} />
    </FormDialogFrame>
  );
}

function BookReadingStatusForm({
  onCancel,
  onConfirm,
  onDone,
  onDraftChange,
}: FormDialogControls & Pick<BookReadingStatusDialogProps, "onConfirm">) {
  const t = useTranslations("books.library.readingStatusDialog");
  const tOptions = useTranslations("books.readingStatus.options");
  const locale = useLocale();
  const today = todayIsoDay(useProfileTimeZone());
  const [value, setValue] = useState<ReadingStatus>(DEFAULT_READING_STATUS);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const inFlight = useRef(false);

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: value !== DEFAULT_READING_STATUS,
    isPending: isSubmitting,
  });

  async function save() {
    if (inFlight.current) return;
    inFlight.current = true;
    setIsSubmitting(true);
    try {
      await onConfirm(value);
      onDone();
    } catch {
      return;
    } finally {
      inFlight.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <FormDialogForm isBusy={isSubmitting} onSubmit={() => void save()}>
      <FormDialogBody>
        <StatusChipGroup
          label={t("title")}
          onValueChange={(next) => {
            const match = ReadingStatusSchema.options.find((status) => status === next);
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
      </FormDialogBody>
      <FormDialogFooter isBusy={isSubmitting} onCancel={onCancel} submitLabel={t("confirm")} />
    </FormDialogForm>
  );
}
