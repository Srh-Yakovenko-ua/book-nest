"use client";

import type { BookView, Nullable, ReadingQueueRemovedEntry } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import type { FeedbackMessage } from "@/lib/recovery-feedback";

import { classifyMutationError } from "@/lib/api-errors";
import { assertNever } from "@/lib/assert-never";
import { showRecoveryToast, showUnknownOutcome } from "@/lib/recovery-feedback";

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

type QueueRemovalBook = Pick<BookView, "id"> & QueuePrioritySettings;

type QueueRemovalRequest = {
  book: QueueRemovalBook;
  onProceed?: () => void;
};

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
      const { position } = await returnToQueue.mutateAsync(removed);
      return returnedMessage({ position, previousPosition: removed.previousPosition });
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
    removed,
    settingsLoss,
  }: {
    removed: ReadingQueueRemovedEntry;
    settingsLoss: readonly QueueSetting[];
  }) {
    if (settingsLoss.length > 0) {
      toast.success(t("toast"));
      return;
    }
    showRecoveryToast({
      action: {
        accessibleLabel: t("returnAction"),
        label: t("returnAction"),
        pendingTitle: tCommon("pending.returning"),
        run: () => returnBook(removed),
      },
      durability: { kind: "transient" },
      message: { title: t("toast"), tone: "success" },
      targetKey: `queue:${removed.bookId}`,
    });
  }

  function announceRemovalFailure(error: unknown) {
    if (classifyMutationError(error).kind === "unknown") {
      showUnknownOutcome(unknownOutcome);
      return;
    }
    toast.error(t("error"));
  }

  async function removeOnce(target: QueueRemovalTarget): Promise<boolean> {
    const { bookId } = target;
    if (removingBookIds.current.has(bookId)) return false;
    removingBookIds.current.add(bookId);
    try {
      return await removeAndAnnounce(target);
    } finally {
      removingBookIds.current.delete(bookId);
    }
  }

  async function removeAndAnnounce(target: QueueRemovalTarget): Promise<boolean> {
    const removed = await remove.mutateAsync(target.bookId).then(
      (result) => result.removed,
      (error: unknown) => {
        announceRemovalFailure(error);
        return null;
      },
    );
    if (removed === null) return false;
    announceRemoved({ removed, settingsLoss: target.settingsLoss });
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
