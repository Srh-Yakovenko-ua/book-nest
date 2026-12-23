"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import type { FormDialogControls } from "@/hooks/use-form-dialog";

import { FormDialogBody, FormDialogFrame } from "@/components/form-dialog-frame";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { Skeleton } from "@/components/ui/skeleton";
import { useFormDialog } from "@/hooks/use-form-dialog";

import type { DeliveryOrderCardModel } from "../model/order-card-model";

import { useBookOrder } from "../api/use-book-order";
import { EditOrderForm } from "./edit-order-form";

export function EditOrderDialog({
  onOpenChange,
  order,
}: {
  onOpenChange: (open: boolean) => void;
  order: DeliveryOrderCardModel;
}) {
  const t = useTranslations("delivery.manage");
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open: true });

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={t("editOrderDescription")}
      size="wide"
      title={t("editOrder")}
    >
      <EditOrderContent {...dialog.form} orderId={order.id} />
    </FormDialogFrame>
  );
}

function EditOrderContent({
  orderId,
  ...controls
}: FormDialogControls & {
  orderId: string;
}) {
  const t = useTranslations("common.form.errors");
  const query = useBookOrder(orderId);
  const [cachedAt] = useState(query.dataUpdatedAt);
  const retry = { isRetrying: query.isFetching, onRetry: () => void query.refetch() };

  if (query.data === undefined || query.dataUpdatedAt === cachedAt) {
    return (
      <FormDialogBody>
        <RefetchErrorBanner message={t("load")} state={query.isError ? retry : null} />
        {query.isError ? null : (
          <>
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-24 w-full" />
          </>
        )}
      </FormDialogBody>
    );
  }

  return (
    <EditOrderForm
      {...controls}
      order={query.data}
      refetchError={query.isRefetchError ? retry : null}
    />
  );
}
