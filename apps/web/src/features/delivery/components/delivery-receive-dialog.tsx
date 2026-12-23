"use client";

import type { BookOrderView, ReceiveShipmentsResultView } from "@app/shared";

import { useTranslations } from "next-intl";
import { toast } from "sonner";

import type { FormDialogControls } from "@/hooks/use-form-dialog";

import { FormDialogFooter, FormDialogForm, FormDialogFrame } from "@/components/form-dialog-frame";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { useFormDialog } from "@/hooks/use-form-dialog";
import { linkSavedToast } from "@/lib/recovery-feedback";

import { useReceiveShipment, useReceiveShipments } from "../api/use-order-shipment-actions";
import { useDeliverySubmission } from "../hooks/use-delivery-submission";
import { DeliveryFormNotices } from "./delivery-form-notices";

export type DeliveryReceiveTarget =
  | { bookCount: number; kind: "shipment"; shipmentId: string }
  | { bookCount: number; kind: "shipments"; shipmentIds: string[] };

type DeliveryReceiveDialogProps = {
  onOpenChange: (open: boolean) => void;
  onReceived?: () => void;
  open: boolean;
  target: DeliveryReceiveTarget;
};

export function DeliveryReceiveDialog({
  onOpenChange,
  onReceived,
  open,
  target,
}: DeliveryReceiveDialogProps) {
  const t = useTranslations("delivery.receiveDialog");
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={t("description", { count: target.bookCount })}
      initialFocus={focusConfirmation}
      size="standard"
      title={t("title")}
    >
      <ReceiveForm {...dialog.form} onReceived={onReceived} target={target} />
    </FormDialogFrame>
  );
}

function focusConfirmation(event: Event) {
  event.preventDefault();
  if (!(event.currentTarget instanceof HTMLElement)) return;
  event.currentTarget.querySelector<HTMLElement>("button[type='submit']")?.focus();
}

function ReceiveForm({
  onCancel,
  onDone,
  onDraftChange,
  onReceived,
  target,
}: FormDialogControls & Pick<DeliveryReceiveDialogProps, "onReceived" | "target">) {
  const t = useTranslations("delivery.receiveDialog");
  const tToast = useTranslations("delivery.toast");
  const receiveShipment = useReceiveShipment();
  const receiveShipments = useReceiveShipments();
  const submission = useDeliverySubmission({
    onDone: () => {
      onReceived?.();
      onDone();
    },
  });

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: false,
    isPending: submission.isBusy,
    isUnresolved: submission.isUnresolved,
  });

  function announceShipment({ result }: { result?: BookOrderView }) {
    linkSavedToast({
      toastId: toast.success(tToast("receivedBulk", { count: target.bookCount })),
      write: result,
    });
  }

  function announceShipments({ result }: { result?: ReceiveShipmentsResultView }) {
    if (result === undefined) return;
    const received = result.receivedShipmentIds.length;
    const skipped = result.skipped.length;
    if (skipped > 0) {
      toast.warning(tToast("receivedShipmentsPartial", { received, skipped }));
      return;
    }
    linkSavedToast({
      toastId: toast.success(tToast("receivedShipments", { count: received })),
      write: result,
    });
  }

  function confirm() {
    if (submission.isUnresolved) return;
    if (target.kind === "shipment") {
      submission.save({
        announce: announceShipment,
        verify: null,
        write: () => receiveShipment.mutateAsync(target.shipmentId),
      });
      return;
    }
    submission.save({
      announce: announceShipments,
      verify: null,
      write: () => receiveShipments.mutateAsync(target.shipmentIds),
    });
  }

  return (
    <FormDialogForm isBusy={submission.isBusy} onSubmit={confirm}>
      <FormDialogFooter
        isBusy={submission.isBusy}
        isSubmitDisabled={submission.isUnresolved}
        onCancel={onCancel}
        submitLabel={t("confirm")}
      >
        <DeliveryFormNotices submission={submission} />
      </FormDialogFooter>
    </FormDialogForm>
  );
}
