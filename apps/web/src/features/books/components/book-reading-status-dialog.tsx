"use client";

import type { Nullable, ReadingStatus } from "@app/shared";

import { ReadingStatusSchema } from "@app/shared";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import type { BulkFormDialogProps } from "@/components/bulk-selection/use-bulk-form";

import { SelectionScopeField } from "@/components/bulk-selection/selection-scope";
import { useBulkForm } from "@/components/bulk-selection/use-bulk-form";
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
import { focusDialogContent } from "@/lib/dialog-initial-focus";
import { formatDate } from "@/lib/format";
import { todayIsoDay } from "@/lib/iso-day";

import type { StatusTargetConfirmation } from "../hooks/use-status-target";

import { useStatusTarget } from "../hooks/use-status-target";
import { StatusChipGroup } from "./status-chip-group";
import { StatusPreviewSummary } from "./status-preview-summary";

type BookReadingStatusDialogProps = BulkFormDialogProps<StatusTargetConfirmation<ReadingStatus>>;

export function BookReadingStatusDialog(props: BookReadingStatusDialogProps) {
  const t = useTranslations("books.library.readingStatusDialog");
  const { form, frame } = useFormDialog({ onClose: props.onClose, open: true });

  return (
    <FormDialogFrame
      {...frame}
      description={t("description", { count: props.candidates.allIds.length })}
      initialFocus={focusDialogContent}
      size="extended"
      title={t("title")}
    >
      <BookReadingStatusForm {...form} {...props} />
    </FormDialogFrame>
  );
}

function BookReadingStatusForm({
  candidates,
  onCancel,
  onConfirm,
  onDone,
  onDraftChange,
}: BookReadingStatusDialogProps & FormDialogControls) {
  const t = useTranslations("books.library.readingStatusDialog");
  const tCommon = useTranslations("common");
  const tOptions = useTranslations("books.readingStatus.options");
  const locale = useLocale();
  const today = todayIsoDay(useProfileTimeZone());
  const [target, setTarget] = useState<Nullable<ReadingStatus>>(null);
  const { isSubmitting, scopeField, submit, targetIds } = useBulkForm({ candidates, onDone });
  const { excluded, isAllAlready, isReady, preview } = useStatusTarget({
    input:
      target === null || targetIds === null
        ? null
        : { bookIds: [...targetIds], kind: "reading", target },
    isPaused: isSubmitting,
  });

  useReportCloseGuardDraft(onDraftChange, { isDirty: target !== null, isPending: isSubmitting });

  return (
    <FormDialogForm
      isBusy={isSubmitting}
      onSubmit={() => {
        if (target === null || !isReady) return;
        void submit((ids) => onConfirm(ids, { excluded, target }));
      }}
    >
      <FormDialogBody>
        <SelectionScopeField {...scopeField} />
        <StatusChipGroup
          label={t("chooseStatus")}
          onValueChange={(next) => {
            const match = ReadingStatusSchema.options.find((status) => status === next);
            if (match !== undefined) setTarget(match);
          }}
          options={readingStatuses.map((entry) => ({
            icon: <UiIcon name={entry.icon} size={16} />,
            label: tOptions(entry.value),
            value: entry.value,
          }))}
          value={target ?? ""}
        />
        {target === null ? (
          <p className="text-sm text-muted-foreground">{t("chooseStatus")}</p>
        ) : (
          <p className="text-sm text-foreground">
            {t("date", { date: formatDate(today, locale) })}
          </p>
        )}
        <StatusPreviewSummary preview={preview} />
      </FormDialogBody>
      <FormDialogFooter
        cancelLabel={isAllAlready ? tCommon("close") : undefined}
        isBusy={isSubmitting}
        isSubmitDisabled={!isReady}
        onCancel={isAllAlready ? onDone : onCancel}
        submitLabel={t("confirm")}
      />
    </FormDialogForm>
  );
}
