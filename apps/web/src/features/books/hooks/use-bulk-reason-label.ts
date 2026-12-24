"use client";

import { BulkActionDetailCodeSchema } from "@app/shared";
import { useTranslations } from "next-intl";
import { z } from "zod";

import type { BulkItemResult } from "@/components/bulk-selection/operation-model";

const DeleteReasonSchema = z.enum([
  "activeDelivery",
  "activeLoan",
  "alreadyTrashed",
  "unavailable",
]);

export function useBulkReasonLabel() {
  const tReasons = useTranslations("books.library.bulk.reasons");
  const tDelete = useTranslations("books.deleteConfirm.feedback.reasons");
  const tResult = useTranslations("common.bulkSelection.result");

  return ({ outcome, reason }: BulkItemResult): string | undefined => {
    const detail = BulkActionDetailCodeSchema.safeParse(reason);
    if (detail.success) return tReasons(detail.data);
    const deletion = DeleteReasonSchema.safeParse(reason);
    if (deletion.success) return tDelete(deletion.data);
    return outcome === "skipped" ? tResult("actionUnavailable") : undefined;
  };
}
