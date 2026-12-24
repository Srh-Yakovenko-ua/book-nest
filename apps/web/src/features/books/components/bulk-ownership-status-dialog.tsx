"use client";

import type { BulkOwnershipTarget, Nullable } from "@app/shared";

import { BulkOwnershipTargetSchema } from "@app/shared";
import { useTranslations } from "next-intl";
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
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { ownershipStatuses } from "@/lib/book-status";
import { focusDialogContent } from "@/lib/dialog-initial-focus";

import type { StatusTargetConfirmation } from "../hooks/use-status-target";

import { useStatusTarget } from "../hooks/use-status-target";
import { StatusChipGroup } from "./status-chip-group";
import { StatusPreviewSummary } from "./status-preview-summary";

type BulkOwnershipStatusDialogProps = BulkFormDialogProps<
  StatusTargetConfirmation<BulkOwnershipTarget>
>;

export function BulkOwnershipStatusDialog(props: BulkOwnershipStatusDialogProps) {
  const t = useTranslations("books.library.ownershipDialog");
  const { form, frame } = useFormDialog({ onClose: props.onClose, open: true });

  return (
    <FormDialogFrame
      {...frame}
      description={t("bulkDescription", { count: props.candidates.allIds.length })}
      initialFocus={focusDialogContent}
      size="standard"
      title={t("title")}
    >
      <BulkOwnershipForm {...form} {...props} />
    </FormDialogFrame>
  );
}

function BulkOwnershipForm({
  candidates,
  onCancel,
  onConfirm,
  onDone,
  onDraftChange,
}: BulkOwnershipStatusDialogProps & FormDialogControls) {
  const t = useTranslations("books.library.ownershipDialog");
  const tCommon = useTranslations("common");
  const [target, setTarget] = useState<Nullable<BulkOwnershipTarget>>(null);
  const { isSubmitting, scopeField, submit, targetIds } = useBulkForm({ candidates, onDone });
  const { excluded, isAllAlready, isReady, preview } = useStatusTarget({
    input:
      target === null || targetIds === null
        ? null
        : { bookIds: [...targetIds], kind: "ownership", target },
    isPaused: isSubmitting,
  });

  useReportCloseGuardDraft(onDraftChange, { isDirty: target !== null, isPending: isSubmitting });

  const options = BulkOwnershipTargetSchema.options.flatMap((value) => {
    const entry = ownershipStatuses.find((status) => status.value === value);
    if (entry === undefined) return [];
    return [{ icon: <UiIcon name={entry.icon} size={16} />, label: t(`targets.${value}`), value }];
  });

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
          label={t("title")}
          onValueChange={(next) => {
            const match = BulkOwnershipTargetSchema.options.find((value) => value === next);
            if (match !== undefined) setTarget(match);
          }}
          options={options}
          value={target ?? ""}
        />
        <StatusPreviewSummary preview={preview} />
        <p className="text-sm text-muted-foreground">{t("serverCheck")}</p>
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
