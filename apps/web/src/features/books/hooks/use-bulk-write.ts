"use client";

import type { BulkActionResult } from "@app/shared";

import { useTranslations } from "next-intl";
import { toast } from "sonner";

import type { FeedbackSession } from "@/lib/recovery-feedback";

import { classifyMutationError } from "@/lib/api-errors";
import { captureFeedbackSession, isFeedbackSessionCurrent } from "@/lib/recovery-feedback";

import type { BulkItemCounts, BulkItemsReport } from "../model/bulk-result";

import { bulkItemsReport, verifiedBulkResult } from "../model/bulk-result";

type BulkWrite = {
  announceCount: (result: BulkActionResult) => void;
  bookIds: readonly string[];
  deselect: (bookIds: readonly string[]) => void;
  findApplied: (bookIds: readonly string[]) => Promise<readonly string[]>;
  retry: (bookIds: readonly string[]) => Promise<unknown>;
  success: (count: number) => string;
  write: () => Promise<BulkActionResult>;
};

type ToastId = number | string;

export function useBulkWrite() {
  const t = useTranslations("books.library.bulkResult");

  function summaryOf({ failed, skipped, succeeded, total, unknown }: BulkItemCounts): string {
    return [
      succeeded > 0 ? t("items.succeeded", { count: succeeded, total }) : null,
      failed > 0 ? t("items.failed", { count: failed }) : null,
      skipped > 0 ? t("items.skipped", { count: skipped }) : null,
      unknown > 0 ? t("items.unknown", { count: unknown }) : null,
    ]
      .filter((part) => part !== null)
      .join(" · ");
  }

  function announceItems({
    bulk,
    report,
    toastId,
  }: {
    bulk: BulkWrite;
    report: BulkItemsReport;
    toastId?: ToastId;
  }) {
    const { counts, failedIds, settledIds } = report;
    if (counts.succeeded === counts.total) {
      toast.success(bulk.success(counts.succeeded), { id: toastId });
      return;
    }
    bulk.deselect(settledIds);
    const summary = summaryOf(counts);
    if (counts.skipped === counts.total) {
      toast.info(t("none"), { description: counts.total > 1 ? summary : undefined, id: toastId });
      return;
    }
    const retryFailed = {
      label: t("retryFailed"),
      onClick: () => void bulk.retry(failedIds).catch(() => undefined),
    };
    toast.warning(summary, {
      action: failedIds.length === 0 ? undefined : retryFailed,
      id: toastId,
    });
  }

  async function verifyUnconfirmed({
    bulk,
    error,
    session,
  }: {
    bulk: BulkWrite;
    error: unknown;
    session: FeedbackSession;
  }): Promise<BulkActionResult> {
    if (!isFeedbackSessionCurrent(session)) throw error;
    const toastId = toast.loading(t("verifying"));
    const appliedIds = await bulk.findApplied(bulk.bookIds).catch(() => []);
    if (!isFeedbackSessionCurrent(session)) {
      toast.dismiss(toastId);
      throw error;
    }
    if (appliedIds.length === 0) {
      const count = bulk.bookIds.length;
      toast.error(t("unknown"), {
        description: count > 1 ? t("items.unknown", { count }) : undefined,
        id: toastId,
      });
      throw error;
    }
    const result = verifiedBulkResult({ appliedIds, bookIds: bulk.bookIds });
    const report = bulkItemsReport({ bookIds: bulk.bookIds, result });
    if (report !== null) announceItems({ bulk, report, toastId });
    return result;
  }

  return async function runBulkWrite(bulk: BulkWrite): Promise<BulkActionResult> {
    const session = captureFeedbackSession();
    let result: BulkActionResult;
    try {
      result = await bulk.write();
    } catch (error) {
      if (classifyMutationError(error).kind === "unknown") {
        return verifyUnconfirmed({ bulk, error, session });
      }
      toast.error(t("rejected"));
      throw error;
    }
    if (!isFeedbackSessionCurrent(session)) return result;
    const report = bulkItemsReport({ bookIds: bulk.bookIds, result });
    if (report === null) bulk.announceCount(result);
    else announceItems({ bulk, report });
    return result;
  };
}
