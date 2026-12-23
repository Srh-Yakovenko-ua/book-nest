"use client";

import { useTranslations } from "next-intl";
import { toast } from "sonner";

import type { FormDialogControls } from "@/hooks/use-form-dialog";

import { FormDialogFooter, FormDialogForm, FormDialogFrame } from "@/components/form-dialog-frame";
import { useReadFreshBook } from "@/features/books/api/use-book";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { useFormDialog } from "@/hooks/use-form-dialog";
import { linkSavedToast } from "@/lib/recovery-feedback";

import type { DeliveryOrderCardModel, DeliveryShipmentGroupModel } from "../model/order-card-model";

import { useCancelShipment } from "../api/use-order-shipment-actions";
import { useDeliverySubmission } from "../hooks/use-delivery-submission";
import { AddShipmentForm } from "./add-shipment-form";
import { DeliveryFormNotices } from "./delivery-form-notices";
import { EditOrderDialog } from "./edit-order-dialog";
import { EditShipmentForm } from "./edit-shipment-form";

export type OrderShipmentAction =
  | { kind: "add-shipment"; order: DeliveryOrderCardModel }
  | { kind: "cancel-shipment"; shipment: DeliveryShipmentGroupModel }
  | { kind: "edit-order"; order: DeliveryOrderCardModel }
  | { kind: "edit-shipment"; shipment: DeliveryShipmentGroupModel };

type ShipmentAction = Exclude<OrderShipmentAction, { kind: "edit-order" }>;

const SHIPMENT_COPY = {
  "add-shipment": { description: "addShipmentDescription", title: "addShipment" },
  "cancel-shipment": { description: "cancelShipmentDescription", title: "cancelShipment" },
  "edit-shipment": { description: "editShipmentDescription", title: "editShipment" },
} as const;

export function OrderShipmentActionDialog({
  action,
  onOpenChange,
}: {
  action: OrderShipmentAction;
  onOpenChange: (open: boolean) => void;
}) {
  if (action.kind === "edit-order") {
    return <EditOrderDialog onOpenChange={onOpenChange} order={action.order} />;
  }
  return <ShipmentDialog action={action} onOpenChange={onOpenChange} />;
}

function CancelShipmentForm({
  onCancel,
  onDone,
  onDraftChange,
  shipment,
}: FormDialogControls & { shipment: DeliveryShipmentGroupModel }) {
  const t = useTranslations("delivery.manage");
  const cancelShipment = useCancelShipment(shipment.id ?? "");
  const readFreshBook = useReadFreshBook();
  const submission = useDeliverySubmission({ onDone });
  const cancelledItem = shipment.books[0];

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: false,
    isPending: submission.isBusy,
    isUnresolved: submission.isUnresolved,
  });

  function confirm() {
    submission.save({
      announce: ({ result }) =>
        linkSavedToast({ toastId: toast.success(t("shipmentCancelled")), write: result }),
      verify:
        cancelledItem === undefined
          ? null
          : async () => {
              const { latest } = (await readFreshBook(cancelledItem.bookId)).delivery;
              return latest?.id === cancelledItem.id && latest.cancelledAt !== null;
            },
      write: () => cancelShipment.mutateAsync({ keepAsWantToBuy: true }),
    });
  }

  return (
    <FormDialogForm
      isBusy={submission.isBusy}
      onSubmit={() => {
        if (!submission.isRepeatUnsafe) confirm();
      }}
    >
      <FormDialogFooter
        cancelLabel={t("close")}
        isBusy={submission.isBusy}
        isSubmitDisabled={submission.isRepeatUnsafe}
        onCancel={onCancel}
        submitLabel={t("confirmCancel")}
        submitVariant="destructive"
      >
        <DeliveryFormNotices submission={submission} />
      </FormDialogFooter>
    </FormDialogForm>
  );
}

function ShipmentDialog({
  action,
  onOpenChange,
}: {
  action: ShipmentAction;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("delivery.manage");
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open: true });
  const copy = SHIPMENT_COPY[action.kind];

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={t(copy.description)}
      size="standard"
      title={t(copy.title)}
    >
      <ShipmentForm {...dialog.form} action={action} />
    </FormDialogFrame>
  );
}

function ShipmentForm({ action, ...controls }: FormDialogControls & { action: ShipmentAction }) {
  switch (action.kind) {
    case "add-shipment":
      return <AddShipmentForm {...controls} order={action.order} />;
    case "cancel-shipment":
      return <CancelShipmentForm {...controls} shipment={action.shipment} />;
    case "edit-shipment":
      return <EditShipmentForm {...controls} shipment={action.shipment} />;
  }
}
