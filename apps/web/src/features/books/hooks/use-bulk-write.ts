"use client";

import type { BulkActionResult, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef } from "react";
import { toast } from "sonner";

import type { FeedbackSession } from "@/lib/recovery-feedback";

import { classifyMutationError } from "@/lib/api-errors";
import {
  captureFeedbackSession,
  isFeedbackSessionCurrent,
  linkSavedToast,
} from "@/lib/recovery-feedback";

import type { BulkItemCounts, BulkItemsReport } from "../model/bulk-result";

import {
  bulkItemsReport,
  unconfirmedBulkReport,
  unconfirmedBulkResult,
} from "../model/bulk-result";

type BulkWrite = {
  announceCount: (result: BulkActionResult) => void;
  bookIds: readonly string[];
  deselect: (bookIds: readonly string[]) => void;
  findAsRequested: (bookIds: readonly string[]) => Promise<readonly string[]>;
  retry: (bookIds: readonly string[]) => Promise<unknown>;
  success: (count: number) => string;
  write: () => Promise<BulkActionResult>;
};

type ToastId = number | string;

const LASTING_TOAST = { duration: Number.POSITIVE_INFINITY } as const;

export function useBulkWrite() {
  const t = useTranslations("books.library.bulkResult");
  const lastingToastId = useRef<Nullable<ToastId>>(null);

  function summaryOf({
    alreadyAsRequested,
    failed,
    skipped,
    succeeded,
    total,
    unknown,
  }: BulkItemCounts): string {
    return [
      succeeded > 0 ? t("items.succeeded", { count: succeeded, total }) : null,
      alreadyAsRequested > 0
        ? t("items.alreadyAsRequested", { count: alreadyAsRequested, total })
        : null,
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
    result,
  }: {
    bulk: BulkWrite;
    report: BulkItemsReport;
    result: BulkActionResult;
  }) {
    const { counts, failedIds, settledIds } = report;
    if (counts.succeeded === counts.total) {
      linkSavedToast({
        toastId: toast.success(bulk.success(counts.succeeded)),
        write: result,
      });
      return;
    }
    bulk.deselect(settledIds);
    const summary = summaryOf(counts);
    if (counts.skipped === counts.total) {
      toast.info(t("none"), { description: counts.total > 1 ? summary : undefined });
      return;
    }
    const retryFailed = {
      label: t("retryFailed"),
      onClick: () => void bulk.retry(failedIds).catch(() => undefined),
    };
    const toastId = toast.warning(summary, {
      ...(counts.unknown > 0 ? LASTING_TOAST : {}),
      action: failedIds.length === 0 ? undefined : retryFailed,
    });
    if (counts.unknown > 0) lastingToastId.current = toastId;
  }

  function dismissLastingToast() {
    if (lastingToastId.current === null) return;
    toast.dismiss(lastingToastId.current);
    lastingToastId.current = null;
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
    const asRequestedIds = await bulk.findAsRequested(bulk.bookIds).catch(() => []);
    if (!isFeedbackSessionCurrent(session)) {
      toast.dismiss(toastId);
      throw error;
    }
    const { counts, settledIds } = unconfirmedBulkReport({ asRequestedIds, bookIds: bulk.bookIds });
    const summary = counts.total > 1 ? summaryOf(counts) : undefined;
    lastingToastId.current = toastId;
    if (settledIds.length === 0) {
      toast.error(t("unknown"), { ...LASTING_TOAST, description: summary, id: toastId });
      throw error;
    }
    bulk.deselect(settledIds);
    const title = counts.unknown === 0 ? t("alreadyAsRequested") : t("unknown");
    toast.warning(title, { ...LASTING_TOAST, description: summary, id: toastId });
    return unconfirmedBulkResult(bulk.bookIds);
  }

  return async function runBulkWrite(bulk: BulkWrite): Promise<BulkActionResult> {
    const session = captureFeedbackSession();
    dismissLastingToast();
    let result: BulkActionResult;
    try {
      result = await bulk.write();
    } catch (error) {
      if (classifyMutationError(error).kind === "unknown") {
        return verifyUnconfirmed({ bulk, error, session });
      }
      if (isFeedbackSessionCurrent(session)) toast.error(t("rejected"));
      throw error;
    }
    if (!isFeedbackSessionCurrent(session)) return result;
    const report = bulkItemsReport({ bookIds: bulk.bookIds, result });
    if (report === null) bulk.announceCount(result);
    else announceItems({ bulk, report, result });
    return result;
  };
}
