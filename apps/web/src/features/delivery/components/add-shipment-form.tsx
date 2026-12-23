"use client";

import type { Nullable } from "@app/shared";

import { UpdateShipmentInputSchema } from "@app/shared";
import { useTranslations } from "next-intl";
import { useRef } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import type { FormDialogControls } from "@/hooks/use-form-dialog";

import { FormDialogBody, FormDialogFooter, FormDialogForm } from "@/components/form-dialog-frame";
import { useDeliveryErrorText } from "@/features/books/hooks/use-delivery-error-text";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useLocalizedResolver } from "@/hooks/use-localized-resolver";
import { applyMappedFieldErrors } from "@/lib/api-errors";
import { linkSavedToast } from "@/lib/recovery-feedback";

import type { DeliveryOrderCardModel } from "../model/order-card-model";

import { useCreateShipment } from "../api/use-order-shipment-actions";
import { useReadFreshOrder } from "../api/use-read-fresh-order";
import { useDeliverySubmission } from "../hooks/use-delivery-submission";
import { canonicalText } from "../model/canonical-text";
import { DeliveryFormNotices } from "./delivery-form-notices";
import { TextField } from "./order-dialog-parts";

const AddShipmentSchema = z.object({
  trackingNumber: z.string().pipe(UpdateShipmentInputSchema.shape.trackingNumber.unwrap().unwrap()),
});

type AddShipmentValues = z.input<typeof AddShipmentSchema>;

export function AddShipmentForm({
  onCancel,
  onDone,
  onDraftChange,
  order,
}: FormDialogControls & { order: DeliveryOrderCardModel }) {
  const t = useTranslations("delivery.manage");
  const tForm = useTranslations("common.form");
  const deliveryErrorText = useDeliveryErrorText();
  const formRef = useRef<HTMLFormElement>(null);
  const createShipment = useCreateShipment(order.id);
  const readFreshOrder = useReadFreshOrder();
  const submission = useDeliverySubmission({ onDone });
  const itemIds = order.shipments
    .filter(({ id }) => id === null)
    .flatMap(({ books }) => books.map(({ id }) => id));
  const {
    control,
    formState: { errors, submitCount },
    getValues,
    handleSubmit,
    setError,
  } = useForm({
    defaultValues: { trackingNumber: "" },
    resolver: useLocalizedResolver(AddShipmentSchema),
    shouldFocusError: false,
  });
  const typedTrackingNumber = useWatch({ control, name: "trackingNumber" });
  const isSubmitDisabled = submission.hasUnsavedLaterInput || submission.isRepeatUnsafe;

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: typedTrackingNumber.trim() !== "",
    isPending: submission.isBusy,
    isUnresolved: submission.isUnresolved,
  });
  useInvalidFieldFocus({
    attempt: submitCount,
    containerRef: formRef,
    isBusy: submission.isBusy,
  });

  function explainRejection(error: unknown): Nullable<string> {
    const { isFullyHandled } = applyMappedFieldErrors<AddShipmentValues>({
      error,
      form: { setError },
      targetOf: ({ field }) =>
        field === "trackingNumber" ? { message: tForm("errors.invalidValue"), path: field } : null,
    });
    return isFullyHandled ? null : deliveryErrorText(error);
  }

  function save() {
    const trackingNumber = canonicalText({
      schema: UpdateShipmentInputSchema.shape.trackingNumber,
      value: getValues("trackingNumber"),
    });
    submission.save({
      announce: ({ result }) =>
        linkSavedToast({ toastId: toast.success(t("shipmentAdded")), write: result }),
      explain: explainRejection,
      readInput: () => getValues(),
      verify: async () => {
        const saved = await readFreshOrder(order.id);
        const shipmentIds = new Set(
          saved.items.filter(({ id }) => itemIds.includes(id)).map(({ shipmentId }) => shipmentId),
        );
        const [shipmentId] = shipmentIds;
        return (
          shipmentIds.size === 1 &&
          saved.shipments.some(
            (shipment) => shipment.id === shipmentId && shipment.trackingNumber === trackingNumber,
          )
        );
      },
      write: () =>
        createShipment.mutateAsync({
          itemIds,
          status: "ordered",
          ...(trackingNumber === null ? {} : { trackingNumber }),
        }),
    });
  }

  return (
    <FormDialogForm
      isBusy={submission.isBusy}
      onSubmit={(event) => {
        if (!isSubmitDisabled) void handleSubmit(save)(event);
      }}
      ref={formRef}
    >
      <FormDialogBody>
        <Controller
          control={control}
          name="trackingNumber"
          render={({ field }) => (
            <TextField
              error={errors.trackingNumber?.message}
              id="add-shipment-tracking-number"
              label={t("trackingNumber")}
              onChange={field.onChange}
              value={field.value}
            />
          )}
        />
        <DeliveryFormNotices submission={submission} />
      </FormDialogBody>
      <FormDialogFooter
        isBusy={submission.isBusy}
        isSubmitDisabled={isSubmitDisabled}
        onCancel={onCancel}
        submitLabel={t("addShipment")}
      />
    </FormDialogForm>
  );
}
