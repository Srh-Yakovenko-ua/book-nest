"use client";

import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";

import type { FeedbackMessage, FeedbackSession } from "@/lib/recovery-feedback";

import { assertNever } from "@/lib/assert-never";
import {
  FEEDBACK_DURATION,
  isFeedbackSessionCurrent,
  showRecoveryToast,
  showTrashFallback,
} from "@/lib/recovery-feedback";

import type {
  BulkDeleteReport,
  DeletedBookReceipt,
  NotDeletedReason,
  RestoreOutcome,
  RestoreTally,
} from "../model/book-delete";

import { useRestoreBook, useRestoreBooks } from "../api/use-book-actions";
import {
  bulkRestoreTally,
  restoreFailureOf,
  restoreTally,
  unrestoredResults,
} from "../model/book-delete";

const BULK_RESTORE_LIMIT = 20;

const REASON_KEY = {
  activeDelivery: "reasons.activeDelivery",
  activeLoan: "reasons.activeLoan",
  alreadyTrashed: "reasons.alreadyTrashed",
  unavailable: "reasons.unavailable",
} as const satisfies Record<NotDeletedReason, string>;

export function useDeletedBooksFeedback() {
  const t = useTranslations("books.deleteConfirm.feedback");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const restoreBook = useRestoreBook();
  const restoreBooks = useRestoreBooks();

  const unknownOutcome: FeedbackMessage = {
    description: tCommon("outcome.unknownDescription"),
    title: tCommon("outcome.unknownTitle"),
    tone: "warning",
  };

  function withTrashHint(message: FeedbackMessage): FeedbackMessage {
    const description = [message.description, t("restoreInTrash")].filter(Boolean).join(" ");
    return { ...message, description };
  }

  function singleRestoreMessage(outcome: RestoreOutcome): FeedbackMessage {
    switch (outcome) {
      case "alreadyActive":
        return { title: t("alreadyRestored"), tone: "info" };
      case "rejected":
        return { title: t("restoreFailed"), tone: "error" };
      case "restored":
        return { title: t("restored"), tone: "success" };
      case "seriesNumberTaken":
        return { description: t("seriesNumberTaken"), title: t("restoreFailed"), tone: "error" };
      case "stale":
        return { description: t("checkTrash"), title: t("restoreStale"), tone: "info" };
      case "unavailable":
        return { title: t("restoreUnavailable"), tone: "error" };
      case "unknown":
        return unknownOutcome;
      default:
        return assertNever(outcome);
    }
  }

  function bulkRestoreMessage({
    alreadyActive,
    failed,
    restored,
    unknown,
  }: RestoreTally): FeedbackMessage {
    const total = alreadyActive + failed + restored + unknown;
    if (alreadyActive === total) {
      return { title: t("booksAlreadyRestored", { count: alreadyActive }), tone: "info" };
    }
    if (restored + alreadyActive === total) {
      return {
        description:
          alreadyActive > 0 ? t("alreadyRestoredPart", { count: alreadyActive }) : undefined,
        title: t("booksRestored", { count: restored }),
        tone: "success",
      };
    }
    if (unknown === total) return unknownOutcome;
    const parts = [
      ...(alreadyActive > 0 ? [t("alreadyRestoredPart", { count: alreadyActive })] : []),
      ...(failed > 0 ? [t("notRestoredPart", { count: failed })] : []),
      ...(unknown > 0 ? [t("unconfirmedPart", { count: unknown })] : []),
    ];
    const description = [...parts, t("checkTrash")].join(" ");
    if (restored === 0 && failed === 0) {
      return { description, title: tCommon("outcome.unknownTitle"), tone: "warning" };
    }
    return {
      description,
      title:
        restored > 0 ? t("booksRestoredPartial", { restored, total }) : t("booksRestoreFailed"),
      tone: failed + alreadyActive === total ? "error" : "warning",
    };
  }

  function notDeletedDescription({ notDeleted, reasons }: BulkDeleteReport): string {
    if (reasons.length === 0) return t("notDeleted", { count: notDeleted });
    const reasonList = new Intl.ListFormat(locale, { type: "conjunction" }).format(
      reasons.map((reason) => t(REASON_KEY[reason])),
    );
    return t("notDeletedBecause", { count: notDeleted, reasons: reasonList });
  }

  function bulkDeleteMessage(report: BulkDeleteReport): FeedbackMessage {
    const deletedCount = report.deleted.length;
    if (report.notDeleted === 0) {
      return { title: t("booksDeleted", { count: deletedCount }), tone: "success" };
    }
    const description = notDeletedDescription(report);
    if (deletedCount === 0) return { description, title: t("noneDeleted"), tone: "info" };
    return {
      description,
      title: t("partialDeleted", { deleted: deletedCount, total: report.total }),
      tone: "warning",
    };
  }

  async function restoreDeleted(deleted: readonly DeletedBookReceipt[]): Promise<RestoreTally> {
    const [first, ...others] = deleted;
    if (first !== undefined && others.length === 0) {
      return restoreTally([await restoreBook.mutateAsync(first).catch(restoreFailureOf)]);
    }
    const receipts = deleted.map(({ bookId, deletedAt }) => ({
      bookId,
      expectedDeletedAt: deletedAt,
    }));
    return bulkRestoreTally(
      await restoreBooks
        .mutateAsync(receipts)
        .catch((error: unknown) => unrestoredResults({ error, receipts })),
    );
  }

  function announceBookDeleted({
    receipt,
    session,
    title,
  }: {
    receipt: DeletedBookReceipt;
    session: FeedbackSession;
    title: string;
  }) {
    const message: FeedbackMessage = { title: t("deleted"), tone: "success" };
    showRecoveryToast({
      action: {
        accessibleLabel: t("restoreBook", { title }),
        label: t("restore"),
        pendingTitle: tCommon("pending.restoring"),
        run: async () =>
          singleRestoreMessage(await restoreBook.mutateAsync(receipt).catch(restoreFailureOf)),
      },
      durability: { entityType: "book", fallback: withTrashHint(message), kind: "trash" },
      message,
      session,
      targetKey: `book:${receipt.bookId}`,
    });
  }

  function announceBooksDeleted({
    report,
    session,
  }: {
    report: BulkDeleteReport;
    session: FeedbackSession;
  }) {
    if (!isFeedbackSessionCurrent(session)) return;
    const message = bulkDeleteMessage(report);
    const { deleted } = report;
    if (deleted.length === 0) {
      present(message);
      return;
    }
    if (deleted.length > BULK_RESTORE_LIMIT) {
      showTrashFallback({ entityType: "book", message: withTrashHint(message), session });
      return;
    }
    showRecoveryToast({
      action: {
        accessibleLabel: t("restoreBooks", { count: deleted.length }),
        label: t("restore"),
        pendingTitle: tCommon("pending.restoring"),
        run: async () => bulkRestoreMessage(await restoreDeleted(deleted)),
      },
      durability: { entityType: "book", fallback: withTrashHint(message), kind: "trash" },
      message,
      session,
      targetKey: `books:${deleted.map((receipt) => receipt.bookId).join(",")}`,
    });
  }

  return { announceBookDeleted, announceBooksDeleted };
}

function present(message: FeedbackMessage) {
  toast[message.tone](message.title, {
    description: message.description,
    duration: FEEDBACK_DURATION.ordinary,
  });
}
