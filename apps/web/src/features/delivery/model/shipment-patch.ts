import type { ActiveShipmentStatus, ShipmentView, UpdateShipmentInput } from "@app/shared";

import { isActiveShipmentStatus, UpdateShipmentInputSchema } from "@app/shared";
import { z } from "zod";

import { type FieldIssueMessages, localizeIssue } from "@/lib/localized-issue";

import type { DeliveryShipmentGroupModel } from "./order-card-model";

import { canonicalText } from "./canonical-text";

const SHIPMENT_TEXT_FIELDS = [
  "deliveryService",
  "expectedDeliveryDate",
  "note",
  "pickupUntil",
  "trackingNumber",
  "trackingUrl",
] as const;

export type ShipmentFormValues = Record<(typeof SHIPMENT_TEXT_FIELDS)[number], string> & {
  status: ActiveShipmentStatus;
};

export function buildEditShipmentSchema({
  baseline,
  texts,
}: {
  baseline: ShipmentFormValues;
  texts: { messages: FieldIssueMessages; trackingUrl: string };
}) {
  return z.custom<ShipmentFormValues>().superRefine((current, context) => {
    const parsed = UpdateShipmentInputSchema.safeParse(shipmentPatch({ baseline, current }));
    for (const issue of parsed.error?.issues ?? []) {
      context.addIssue({
        code: "custom",
        message: localizeIssue({
          issue,
          messages: texts.messages,
          overrides: { trackingUrl: { invalid: texts.trackingUrl } },
          values: current,
        }),
        path: [...issue.path],
      });
    }
  });
}

export function isShipmentFormField(field: string): field is keyof ShipmentFormValues {
  return field === "status" || SHIPMENT_TEXT_FIELDS.some((name) => name === field);
}

export function isShipmentSaved({
  patch: { deliveryService, ...patch },
  shipment,
}: {
  patch: UpdateShipmentInput;
  shipment: ShipmentView;
}): boolean {
  const savedService = shipment.deliveryService?.name ?? null;
  const isServiceSaved =
    deliveryService === undefined || deliveryService?.toLowerCase() === savedService?.toLowerCase();
  return (
    isServiceSaved &&
    Object.entries(patch).every(
      ([field, value]) => value === undefined || Reflect.get(shipment, field) === value,
    )
  );
}

export function shipmentFormValues(shipment: DeliveryShipmentGroupModel): ShipmentFormValues {
  return {
    deliveryService: shipment.serviceName ?? "",
    expectedDeliveryDate: shipment.expectedDate ?? "",
    note: shipment.note ?? "",
    pickupUntil: shipment.pickupUntil ?? "",
    status:
      shipment.status !== null && isActiveShipmentStatus(shipment.status)
        ? shipment.status
        : "ordered",
    trackingNumber: shipment.trackingNumber ?? "",
    trackingUrl: shipment.trackingUrl ?? "",
  };
}

export function shipmentPatch({
  baseline,
  current,
}: {
  baseline: ShipmentFormValues;
  current: ShipmentFormValues;
}): UpdateShipmentInput {
  const patch: UpdateShipmentInput = {};
  for (const field of SHIPMENT_TEXT_FIELDS) {
    const schema = UpdateShipmentInputSchema.shape[field];
    const next = canonicalText({ schema, value: current[field] });
    if (next !== canonicalText({ schema, value: baseline[field] })) patch[field] = next;
  }
  if (current.status !== baseline.status) patch.status = current.status;
  return patch;
}
