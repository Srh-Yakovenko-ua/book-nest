"use client";

import { useTranslations } from "next-intl";

import type { BulkFormDialogProps } from "@/components/bulk-selection/use-bulk-form";

import { SelectionScopeField } from "@/components/bulk-selection/selection-scope";
import { useBulkForm } from "@/components/bulk-selection/use-bulk-form";
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogForm,
  FormDialogFrame,
} from "@/components/form-dialog-frame";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { focusDialogContent } from "@/lib/dialog-initial-focus";

import type { ReceivePreviewQuery } from "../api/use-receive-preview";
import type { ReceiveConfirmation } from "../model/bulk-receive";

import { useReceivePreview } from "../api/use-receive-preview";
import { receiveConfirmation } from "../model/bulk-receive";

type DeliveryBulkReceiveDialogProps = BulkFormDialogProps<ReceiveConfirmation>;

export function DeliveryBulkReceiveDialog(props: DeliveryBulkReceiveDialogProps) {
  const t = useTranslations("delivery.bulk");
  const { form, frame } = useFormDialog({ onClose: props.onClose, open: true });

  return (
    <FormDialogFrame
      {...frame}
      initialFocus={focusDialogContent}
      size="standard"
      title={t("receive")}
    >
      <BulkReceiveForm {...form} {...props} />
    </FormDialogFrame>
  );
}

function BulkReceiveForm({
  candidates,
  onCancel,
  onConfirm,
  onDone,
  onDraftChange,
}: DeliveryBulkReceiveDialogProps & FormDialogControls) {
  const t = useTranslations("delivery.bulk");
  const { isSubmitting, scopeField, submit, targetIds } = useBulkForm({ candidates, onDone });
  const preview = useReceivePreview({ isPaused: isSubmitting, shipmentIds: targetIds });
  const confirmation = receiveConfirmation(
    preview.isSuccess && !preview.isFetching ? preview.data.items : [],
  );
  const isReady = confirmation.expectedContents.length > 0;

  useReportCloseGuardDraft(onDraftChange, { isDirty: false, isPending: isSubmitting });

  return (
    <FormDialogForm
      isBusy={isSubmitting}
      onSubmit={() => {
        if (isReady) void submit((ids) => onConfirm(ids, confirmation));
      }}
    >
      <FormDialogBody>
        <SelectionScopeField {...scopeField} />
        {targetIds === null ? null : (
          <>
            <div aria-live="polite" className="flex flex-col gap-2 text-sm text-muted-foreground">
              <ReceivePreviewSummary preview={preview} />
            </div>
            <div className="flex flex-col gap-2 rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">
              <p>{t("wholeGroup")}</p>
              <p className="font-medium">{t("noUndo")}</p>
            </div>
          </>
        )}
      </FormDialogBody>
      <FormDialogFooter
        isBusy={isSubmitting}
        isSubmitDisabled={!isReady}
        onCancel={onCancel}
        submitLabel={t("confirm")}
      />
    </FormDialogForm>
  );
}

function ReceivePreviewSummary({ preview }: { preview: ReceivePreviewQuery }) {
  const t = useTranslations("delivery.bulk");
  const tForm = useTranslations("common.bulkSelection.form");
  const tMode = useTranslations("common.bulkSelection.mode");
  const { data, isError, isFetching } = preview;

  if (isFetching) {
    return (
      <p className="flex items-center gap-2">
        <Spinner />
        {tForm("checking")}
      </p>
    );
  }

  if (isError || data === undefined) {
    return (
      <>
        <p className="text-error" role="alert">
          {tForm("rejected")}
        </p>
        <Button
          className="min-h-11 self-start"
          onClick={() => void preview.refetch()}
          size="sm"
          type="button"
          variant="outline"
        >
          {tForm("retryPreview")}
        </Button>
      </>
    );
  }

  const { activeBookCount, eligibleShipmentCount, items } = data;
  const countOf = (status: (typeof items)[number]["status"]) =>
    items.filter((item) => item.status === status).length;
  const alreadyReceived = countOf("already_received");
  const notActive = countOf("not_active");
  const unavailable = countOf("unavailable");

  return (
    <>
      <p>{tMode("selectedShipments", { count: items.length })}</p>
      {eligibleShipmentCount === 0 ? (
        <p className="font-medium text-foreground">{t("noEligible")}</p>
      ) : (
        <>
          <p className="font-medium text-foreground">
            {t("eligible", { count: eligibleShipmentCount, total: items.length })}
          </p>
          <p className="font-medium text-foreground">
            {t("booksToReceive", { count: activeBookCount })}
          </p>
        </>
      )}
      {alreadyReceived > 0 ? <p>{t("alreadyReceived", { count: alreadyReceived })}</p> : null}
      {notActive > 0 ? <p>{t("notActive", { count: notActive })}</p> : null}
      {unavailable > 0 ? <p>{tForm("unavailable", { count: unavailable })}</p> : null}
    </>
  );
}
