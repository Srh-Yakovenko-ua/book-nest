"use client";

import type {
  ListReturnRejectionReason,
  RejectedListReturn,
  RemoveBooksFromListResult,
  RemovedListMembership,
  ReturnBooksToListResult,
} from "@app/shared";

import { useTranslations } from "next-intl";
import { toast } from "sonner";

import type {
  FeedbackMessage,
  FeedbackSession,
  TransientRecoveryReservation,
} from "@/lib/recovery-feedback";

import { classifyMutationError, HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";
import {
  FEEDBACK_DURATION,
  isFeedbackSessionCurrent,
  reserveTransientRecovery,
  showRecoveryCapacityReached,
  showRecoveryToast,
  showUnknownOutcome,
} from "@/lib/recovery-feedback";

import { useReturnBooksToList } from "../api/use-list-membership";

const RETURN_REJECTION_COPY = {
  capacity: "capacity",
  consumed: "notReturnable",
  expired: "notReturnable",
  stale: "notReturnable",
  unavailable: "returnUnavailable",
} as const satisfies Record<ListReturnRejectionReason, string>;

const RETURN_REJECTION_ORDER = ["notReturnable", "capacity", "returnUnavailable"] as const;

export type ListRemovalReport = {
  requestedIds: readonly string[];
  result: RemoveBooksFromListResult;
  title?: string;
};

type ReturnRejectionCopy = (typeof RETURN_REJECTION_ORDER)[number];

export function useListRemovalFeedback(listId: string) {
  const t = useTranslations("lists.details.removal");
  const tToast = useTranslations("lists.details.toast");
  const tCommon = useTranslations("common");
  const returnBooks = useReturnBooksToList(listId);

  const unknownOutcome: FeedbackMessage = {
    description: tCommon("outcome.unknownDescription"),
    title: tCommon("outcome.unknownTitle"),
    tone: "warning",
  };

  function removalMessage({ requestedIds, result }: ListRemovalReport): FeedbackMessage {
    const removed = result.removedItems.length;
    const total = requestedIds.length;
    const alreadyAbsent = result.unchanged.filter(
      (item) => item.reason === "already_absent",
    ).length;
    const unavailable = result.unchanged.filter((item) => item.reason === "unavailable").length;
    const notes = [
      ...(alreadyAbsent > 0 ? [t("alreadyAbsent", { count: alreadyAbsent })] : []),
      ...(unavailable > 0 ? [t("unavailable", { count: unavailable })] : []),
    ];
    if (removed === total) return { title: t("removed", { count: removed }), tone: "success" };
    if (removed > 0) {
      return {
        description: joinSentences(notes),
        title: t("removedPartial", { removed, total }),
        tone: "warning",
      };
    }
    const tone = unavailable > 0 ? "warning" : "info";
    const [firstNote, ...otherNotes] = notes;
    if (total === 1 && firstNote !== undefined) {
      return { description: joinSentences(otherNotes), title: firstNote, tone };
    }
    return { description: joinSentences(notes), title: t("noneRemoved"), tone };
  }

  function returnMessage({
    removedItems,
    result,
  }: {
    removedItems: readonly RemovedListMembership[];
    result: ReturnBooksToListResult;
  }): FeedbackMessage {
    const removedPositions = new Map(removedItems.map((item) => [item.bookId, item.position]));
    const shifted = result.returned.filter(
      (item) => removedPositions.get(item.bookId) !== item.position,
    );
    const rejections = countRejections(result.rejected);
    const issues = [
      ...(result.alreadyPresent.length > 0
        ? [t("alreadyPresent", { count: result.alreadyPresent.length })]
        : []),
      ...RETURN_REJECTION_ORDER.flatMap((copy) =>
        rejections[copy] > 0 ? [t(copy, { count: rejections[copy] })] : [],
      ),
    ];

    if (result.returned.length === 0) {
      const [title = t("notReturnable", { count: removedItems.length }), ...rest] = issues;
      return {
        description: joinSentences(rest),
        title,
        tone: result.rejected.length === 0 ? "info" : "error",
      };
    }

    const [onlyShifted] = shifted;
    const positionNote =
      shifted.length === 0
        ? []
        : [
            removedItems.length === 1 && onlyShifted !== undefined
              ? t("returnedAtPosition", { position: onlyShifted.position })
              : t("positionsAdjusted"),
          ];
    return {
      description: joinSentences([...positionNote, ...issues]),
      title: t("returned", { count: result.returned.length }),
      tone: result.rejected.length === 0 ? "success" : "warning",
    };
  }

  async function returnRemoved({
    report,
    session,
  }: {
    report: ListRemovalReport;
    session: FeedbackSession;
  }) {
    const { removedItems } = report.result;
    const items = removedItems.map(({ bookId, returnToken }) => ({ bookId, returnToken }));
    try {
      return returnMessage({ removedItems, result: await returnBooks.mutateAsync(items) });
    } catch (error) {
      if (isApiErrorStatus(error, HTTP_STATUS.locked)) {
        const reservation = reserveTransientRecovery(session);
        if (reservation !== null) announceRemoval({ report, reservation, session });
        return { title: tCommon("outcome.busy"), tone: "info" } satisfies FeedbackMessage;
      }
      if (classifyMutationError(error).kind === "unknown") return unknownOutcome;
      const message: FeedbackMessage = {
        title: t("notReturnable", { count: items.length }),
        tone: "error",
      };
      return message;
    }
  }

  function present(message: FeedbackMessage) {
    toast[message.tone](message.title, {
      description: message.description,
      duration: FEEDBACK_DURATION.ordinary,
    });
  }

  function announceRemoval({
    report,
    reservation,
    session,
  }: {
    report: ListRemovalReport;
    reservation: TransientRecoveryReservation;
    session: FeedbackSession;
  }) {
    if (!isFeedbackSessionCurrent(session)) return;
    const message = removalMessage(report);
    const { removedItems } = report.result;
    if (removedItems.length === 0) {
      present(message);
      return;
    }
    const { title } = report;
    showRecoveryToast({
      action: {
        accessibleLabel:
          removedItems.length === 1 && title !== undefined
            ? t("undoBook", { title })
            : t("undoBooks", { count: removedItems.length }),
        label: t("undo"),
        pendingTitle: tCommon("pending.returning"),
        run: () => returnRemoved({ report, session }),
      },
      durability: { kind: "transient", reservation },
      message,
      session,
      targetKey: returnTargetKey({ listId, removedItems }),
    });
  }

  function announceRemovalUnknown(session: FeedbackSession) {
    showUnknownOutcome({
      description: tCommon("outcome.unknownDescription"),
      session,
      title: tCommon("outcome.unknownTitle"),
    });
  }

  function announceRemovalFailed() {
    toast.error(tToast("error"));
  }

  function announceCapacityReached() {
    showRecoveryCapacityReached(tCommon("recovery.capacityReached"));
  }

  return {
    announceCapacityReached,
    announceRemoval,
    announceRemovalFailed,
    announceRemovalUnknown,
  };
}

function countRejections(rejected: readonly RejectedListReturn[]) {
  const counts: Record<ReturnRejectionCopy, number> = {
    capacity: 0,
    notReturnable: 0,
    returnUnavailable: 0,
  };
  for (const { reason } of rejected) counts[RETURN_REJECTION_COPY[reason]] += 1;
  return counts;
}

function joinSentences(sentences: readonly string[]): string | undefined {
  return sentences.length === 0 ? undefined : sentences.join(". ");
}

function returnTargetKey({
  listId,
  removedItems,
}: {
  listId: string;
  removedItems: readonly RemovedListMembership[];
}): string {
  const bookIds = removedItems.map((item) => item.bookId).sort((a, b) => a.localeCompare(b));
  return `list:${listId}:books:${bookIds.join(",")}`;
}
