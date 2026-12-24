"use client";

import { useTranslations } from "next-intl";

import type { BulkItemResult } from "@/components/bulk-selection/operation-model";
import type { BulkFormDialogProps } from "@/components/bulk-selection/use-bulk-form";

import { SelectionScopeField } from "@/components/bulk-selection/selection-scope";
import { useBulkForm } from "@/components/bulk-selection/use-bulk-form";
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogForm,
  FormDialogFrame,
} from "@/components/form-dialog-frame";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { focusDialogContent } from "@/lib/dialog-initial-focus";

import type { DeletedVersions } from "../model/book-restore";

import { useBookRestorePreview } from "../api/use-book-restore-preview";
import { restorePreviewExclusions, restoreReceipts, restoreTitles } from "../model/book-restore";
import { RestorePreviewSummary } from "./restore-preview-summary";

export type RestoreConfirmation = {
  excluded: readonly BulkItemResult[];
  titles: ReadonlyMap<string, string>;
};

type RestoreBooksDialogProps = BulkFormDialogProps<RestoreConfirmation> & {
  versions: DeletedVersions;
};

export function RestoreBooksDialog(props: RestoreBooksDialogProps) {
  const t = useTranslations("trash.bulkRestore");
  const { form, frame } = useFormDialog({ onClose: props.onClose, open: true });

  return (
    <FormDialogFrame
      {...frame}
      description={t("scope", { count: props.candidates.allIds.length })}
      initialFocus={focusDialogContent}
      size="standard"
      title={t("title")}
    >
      <RestoreBooksForm {...form} {...props} />
    </FormDialogFrame>
  );
}

function RestoreBooksForm({
  candidates,
  onCancel,
  onConfirm,
  onDone,
  onDraftChange,
  versions,
}: FormDialogControls & RestoreBooksDialogProps) {
  const t = useTranslations("trash");
  const { isSubmitting, scopeField, submit, targetIds } = useBulkForm({ candidates, onDone });
  const preview = useBookRestorePreview({
    isPaused: isSubmitting,
    receipts: restoreReceipts({ bookIds: targetIds ?? [], versions }),
  });
  const isChecked = targetIds !== null && preview.isSuccess && !preview.isFetching;
  const items = isChecked ? preview.data.items : [];
  const isReady = items.some(({ status }) => status === "ready");

  useReportCloseGuardDraft(onDraftChange, { isDirty: false, isPending: isSubmitting });

  return (
    <FormDialogForm
      isBusy={isSubmitting}
      onSubmit={() => {
        if (!isReady) return;
        void submit((bookIds) =>
          onConfirm(bookIds, {
            excluded: restorePreviewExclusions({ bookIds, items }),
            titles: restoreTitles(items),
          }),
        );
      }}
    >
      <FormDialogBody>
        <SelectionScopeField {...scopeField} />
        <RestorePreviewSummary preview={preview} />
      </FormDialogBody>
      <FormDialogFooter
        isBusy={isSubmitting}
        isSubmitDisabled={!isReady}
        onCancel={onCancel}
        submitLabel={t("restore")}
      />
    </FormDialogForm>
  );
}
