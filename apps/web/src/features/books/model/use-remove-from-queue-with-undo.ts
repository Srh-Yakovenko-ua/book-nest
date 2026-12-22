"use client";

import type { BookView, Nullable, ReadingQueueRemovedEntry } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import type {
  FeedbackMessage,
  FeedbackSession,
  TransientRecoveryReservation,
} from "@/lib/recovery-feedback";

import { classifyMutationError } from "@/lib/api-errors";
import { assertNever } from "@/lib/assert-never";
import {
  captureFeedbackSession,
  isFeedbackSessionCurrent,
  linkSavedToast,
  reserveTransientRecovery,
  showRecoveryCapacityReached,
  showRecoveryToast,
  showUnknownOutcome,
} from "@/lib/recovery-feedback";

import type { QueuePrioritySettings, QueueSetting } from "./queue-priority";

import { useRemoveFromQueue, useReturnToReadingQueue } from "../api/use-reading-queue";
import { queueSettingsLoss } from "./queue-priority";
import { queueReturnFailure } from "./reading-queue-errors";

export type QueueRemovalConfirm = {
  isPending: boolean;
  loss: readonly QueueSetting[];
  onCancel: () => void;
  onConfirm: () => void;
  open: boolean;
};

export type QueueRemovalTarget = {
  bookId: string;
  settingsLoss: readonly QueueSetting[];
};

type PendingConfirm = {
  onProceed?: () => void;
  target: QueueRemovalTarget;
};

type QueueRemoval = Awaited<ReturnType<ReturnType<typeof useRemoveFromQueue>["mutateAsync"]>>;

type QueueRemovalBook = Pick<BookView, "id"> & QueuePrioritySettings;

type QueueRemovalRequest = {
  book: QueueRemovalBook;
  onProceed?: () => void;
};

type QueueRemovalUndo =
  { kind: "offered"; reservation: TransientRecoveryReservation } | { kind: "withheld" };

export function useRemoveFromQueueWithUndo() {
  const t = useTranslations("readingQueue.remove");
  const tCommon = useTranslations("common");
  const remove = useRemoveFromQueue();
  const returnToQueue = useReturnToReadingQueue();
  const removingBookIds = useRef(new Set<string>());
  const [pendingConfirm, setPendingConfirm] = useState<Nullable<PendingConfirm>>(null);
  const [confirmLoss, setConfirmLoss] = useState<readonly QueueSetting[]>([]);
  const [isConfirming, setIsConfirming] = useState(false);

  const unknownOutcome = {
    description: tCommon("outcome.unknownDescription"),
    title: tCommon("outcome.unknownTitle"),
  };

  async function returnBook(removed: ReadingQueueRemovedEntry): Promise<FeedbackMessage> {
    try {
      const returned = await returnToQueue.mutateAsync(removed);
      return {
        ...returnedMessage({
          position: returned.position,
          previousPosition: removed.previousPosition,
        }),
        write: returned,
      };
    } catch (error) {
      return returnFailureMessage(error);
    }
  }

  function returnedMessage({
    position,
    previousPosition,
  }: {
    position: Nullable<number>;
    previousPosition: number;
  }): FeedbackMessage {
    if (position === null || position === previousPosition) {
      return { title: t("returnedTitle"), tone: "success" };
    }
    return {
      description: t("positionAdjusted", { previousPosition }),
      title: t("returnedAt", { position }),
      tone: "success",
    };
  }

  function returnFailureMessage(error: unknown): FeedbackMessage {
    const failure = queueReturnFailure(error);
    switch (failure) {
      case "alreadyQueued":
        return { title: t("alreadyQueuedUnknown"), tone: "info" };
      case "closedStatus":
        return { title: t("returnClosed"), tone: "error" };
      case "failed":
        return { title: t("returnError"), tone: "error" };
      case "stale":
        return { description: t("returnStaleHint"), title: t("returnStale"), tone: "warning" };
      case "unknown":
        return { ...unknownOutcome, tone: "warning" };
      default:
        return assertNever(failure);
    }
  }

  function announceRemoved({
    removal,
    session,
    undo,
  }: {
    removal: QueueRemoval;
    session: FeedbackSession;
    undo: QueueRemovalUndo;
  }) {
    if (!isFeedbackSessionCurrent(session)) return;
    if (undo.kind === "withheld") {
      linkSavedToast({ toastId: toast.success(t("toast")), write: removal });
      return;
    }
    const { removed } = removal;
    showRecoveryToast({
      action: {
        accessibleLabel: t("returnAction"),
        label: t("returnAction"),
        pendingTitle: tCommon("pending.returning"),
        run: () => returnBook(removed),
      },
      durability: { kind: "transient", reservation: undo.reservation },
      message: { title: t("toast"), tone: "success" },
      session,
      targetKey: `queue:${removed.bookId}`,
    });
  }

  function announceRemovalFailure({
    error,
    session,
  }: {
    error: unknown;
    session: FeedbackSession;
  }) {
    if (!isFeedbackSessionCurrent(session)) return;
    if (classifyMutationError(error).kind === "unknown") {
      showUnknownOutcome({ ...unknownOutcome, session });
      return;
    }
    toast.error(t("error"));
  }

  async function removeOnce(target: QueueRemovalTarget): Promise<boolean> {
    const { bookId } = target;
    if (removingBookIds.current.has(bookId)) return false;
    const session = captureFeedbackSession();
    const undo = removalUndo({ session, settingsLoss: target.settingsLoss });
    if (undo === null) {
      showRecoveryCapacityReached(tCommon("recovery.capacityReached"));
      return false;
    }
    removingBookIds.current.add(bookId);
    try {
      return await removeAndAnnounce({ session, target, undo });
    } finally {
      removingBookIds.current.delete(bookId);
      if (undo.kind === "offered") undo.reservation.release();
    }
  }

  async function removeAndAnnounce({
    session,
    target,
    undo,
  }: {
    session: FeedbackSession;
    target: QueueRemovalTarget;
    undo: QueueRemovalUndo;
  }): Promise<boolean> {
    const removal = await remove.mutateAsync(target.bookId).catch((error: unknown) => {
      announceRemovalFailure({ error, session });
      return null;
    });
    if (removal === null) return false;
    announceRemoved({ removal, session, undo });
    return true;
  }

  function request({ book, onProceed }: QueueRemovalRequest) {
    const target: QueueRemovalTarget = { bookId: book.id, settingsLoss: queueSettingsLoss(book) };
    if (target.settingsLoss.length > 0) {
      setConfirmLoss(target.settingsLoss);
      setPendingConfirm({ onProceed, target });
      return;
    }
    onProceed?.();
    void removeOnce(target);
  }

  const confirmDialog: QueueRemovalConfirm = {
    isPending: isConfirming,
    loss: confirmLoss,
    onCancel: () => {
      if (!isConfirming) setPendingConfirm(null);
    },
    onConfirm: () => {
      if (pendingConfirm === null || removingBookIds.current.has(pendingConfirm.target.bookId)) {
        return;
      }
      const { onProceed, target } = pendingConfirm;
      setIsConfirming(true);
      void removeOnce(target).then((removed) => {
        setIsConfirming(false);
        if (!removed) return;
        setPendingConfirm(null);
        onProceed?.();
      });
    },
    open: pendingConfirm !== null,
  };

  return {
    confirmDialog,
    isPending: remove.isPending,
    remove: (target: QueueRemovalTarget): Promise<boolean> => removeOnce(target),
    request,
  };
}

function removalUndo({
  session,
  settingsLoss,
}: {
  session: FeedbackSession;
  settingsLoss: readonly QueueSetting[];
}): Nullable<QueueRemovalUndo> {
  if (settingsLoss.length > 0) return { kind: "withheld" };
  const reservation = reserveTransientRecovery(session);
  return reservation === null ? null : { kind: "offered", reservation };
}
