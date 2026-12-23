"use client";

import type { Nullable } from "@app/shared";

import {
  ActiveShipmentStatusSchema,
  DELIVERY_ERROR_CODES,
  SHIPMENT_ACTIVE_STATUSES,
} from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import type { FormDialogControls } from "@/hooks/use-form-dialog";

import { FormDialogBody, FormDialogFooter, FormDialogForm } from "@/components/form-dialog-frame";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DeliveryServiceAutocomplete } from "@/features/books/components/delivery-service-autocomplete";
import { useDeliveryErrorText } from "@/features/books/hooks/use-delivery-error-text";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useFieldIssueMessages } from "@/hooks/use-localized-resolver";
import { applyMappedFieldErrors, isApiErrorCode } from "@/lib/api-errors";
import { linkSavedToast } from "@/lib/recovery-feedback";

import type { DeliveryShipmentGroupModel } from "../model/order-card-model";

import { useUpdateShipment } from "../api/use-order-shipment-actions";
import { useReadActiveOrderOfBook } from "../api/use-read-fresh-order";
import { useDeliverySubmission } from "../hooks/use-delivery-submission";
import {
  buildEditShipmentSchema,
  isShipmentFormField,
  isShipmentSaved,
  shipmentFormValues,
  type ShipmentFormValues,
  shipmentPatch,
} from "../model/shipment-patch";
import { DeliveryFormNotices } from "./delivery-form-notices";
import { Field, invalidProps, LabeledDateField, NoteField, TextField } from "./order-dialog-parts";

export function EditShipmentForm({
  onCancel,
  onDone,
  onDraftChange,
  shipment,
}: FormDialogControls & { shipment: DeliveryShipmentGroupModel }) {
  const t = useTranslations("delivery.manage");
  const tErrors = useTranslations("books.details.delivery.errors");
  const tForm = useTranslations("common.form");
  const tStatus = useTranslations("books.deliveryStatus.labels");
  const messages = useFieldIssueMessages();
  const deliveryErrorText = useDeliveryErrorText();
  const formRef = useRef<HTMLFormElement>(null);
  const [baseline, setBaseline] = useState(() => shipmentFormValues(shipment));
  const updateShipment = useUpdateShipment(shipment.id ?? "");
  const readActiveOrderOfBook = useReadActiveOrderOfBook();
  const submission = useDeliverySubmission({ onDone });
  const carriedBookId = shipment.books[0]?.bookId;
  const {
    control,
    formState: { errors, submitCount },
    getValues,
    handleSubmit,
    setError,
  } = useForm<ShipmentFormValues>({
    defaultValues: baseline,
    resolver: zodResolver(
      buildEditShipmentSchema({
        baseline,
        texts: { messages, trackingUrl: tErrors("trackingUrl") },
      }),
    ),
    shouldFocusError: false,
  });
  const current = { ...baseline, ...useWatch({ control }) };
  const isDirty = Object.keys(shipmentPatch({ baseline, current })).length > 0;
  const isSubmitDisabled = !isDirty || submission.isRepeatUnsafe;

  useReportCloseGuardDraft(onDraftChange, {
    isDirty,
    isPending: submission.isBusy,
    isUnresolved: submission.isUnresolved,
  });
  useInvalidFieldFocus({
    attempt: submitCount,
    containerRef: formRef,
    isBusy: submission.isBusy,
  });

  function fieldOf(name: keyof ShipmentFormValues) {
    return { error: errors[name]?.message, id: `edit-shipment-${name}` };
  }

  function explainRejection(error: unknown): Nullable<string> {
    if (isApiErrorCode(error, DELIVERY_ERROR_CODES.expectedBeforeOrderDate)) {
      setError("expectedDeliveryDate", { message: deliveryErrorText(error), type: "server" });
      return null;
    }
    const { isFullyHandled } = applyMappedFieldErrors<ShipmentFormValues>({
      error,
      form: { setError },
      targetOf: ({ field }) =>
        isShipmentFormField(field) ? { message: tForm("errors.invalidValue"), path: field } : null,
    });
    return isFullyHandled ? null : deliveryErrorText(error);
  }

  function save(values: ShipmentFormValues) {
    const patch = shipmentPatch({ baseline, current: values });
    submission.save({
      announce: ({ result }) =>
        linkSavedToast({ toastId: toast.success(t("shipmentUpdated")), write: result }),
      explain: explainRejection,
      onLaterInput: () => setBaseline(values),
      readInput: () => getValues(),
      verify:
        carriedBookId === undefined
          ? null
          : async () => {
              const order = await readActiveOrderOfBook(carriedBookId);
              const saved = order?.shipments.find(({ id }) => id === shipment.id);
              return saved !== undefined && isShipmentSaved({ patch, shipment: saved });
            },
      write: () => updateShipment.mutateAsync(patch),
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
          name="deliveryService"
          render={({ field }) => (
            <Field {...fieldOf("deliveryService")} label={t("deliveryService")} required={false}>
              <DeliveryServiceAutocomplete
                describedBy={invalidProps(fieldOf("deliveryService"))["aria-describedby"]}
                id={fieldOf("deliveryService").id}
                invalid={errors.deliveryService !== undefined}
                label={t("deliveryService")}
                onChange={field.onChange}
                placeholder={t("deliveryServicePlaceholder")}
                value={field.value}
              />
            </Field>
          )}
        />
        <Controller
          control={control}
          name="expectedDeliveryDate"
          render={({ field }) => (
            <LabeledDateField
              {...fieldOf("expectedDeliveryDate")}
              allowFuture
              label={t("expectedDate")}
              onChange={field.onChange}
              value={field.value}
            />
          )}
        />
        <Controller
          control={control}
          name="pickupUntil"
          render={({ field }) => (
            <LabeledDateField
              {...fieldOf("pickupUntil")}
              allowFuture
              label={t("pickupUntil")}
              onChange={field.onChange}
              value={field.value}
            />
          )}
        />
        <Controller
          control={control}
          name="status"
          render={({ field }) => (
            <Field {...fieldOf("status")} label={t("status")}>
              <Select
                onValueChange={(next) => {
                  const status = ActiveShipmentStatusSchema.safeParse(next);
                  if (status.success) field.onChange(status.data);
                }}
                value={field.value}
              >
                <SelectTrigger
                  {...invalidProps(fieldOf("status"))}
                  className="h-10 w-full data-[size=default]:h-10"
                  id={fieldOf("status").id}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SHIPMENT_ACTIVE_STATUSES.map((option) => (
                    <SelectItem key={option} value={option}>
                      {tStatus(option)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}
        />
        <Controller
          control={control}
          name="trackingNumber"
          render={({ field }) => (
            <TextField
              {...fieldOf("trackingNumber")}
              label={t("trackingNumber")}
              onChange={field.onChange}
              value={field.value}
            />
          )}
        />
        <Controller
          control={control}
          name="trackingUrl"
          render={({ field }) => (
            <TextField
              {...fieldOf("trackingUrl")}
              label={t("trackingUrl")}
              onChange={field.onChange}
              type="url"
              value={field.value}
            />
          )}
        />
        <Controller
          control={control}
          name="note"
          render={({ field }) => (
            <NoteField
              {...fieldOf("note")}
              label={t("note")}
              onChange={field.onChange}
              value={field.value}
            />
          )}
        />
        <DeliveryFormNotices submission={submission} />
      </FormDialogBody>
      <FormDialogFooter
        hint={isDirty ? undefined : tForm("noChanges")}
        isBusy={submission.isBusy}
        isSubmitDisabled={isSubmitDisabled}
        onCancel={onCancel}
        submitLabel={tForm("save")}
      />
    </FormDialogForm>
  );
}
