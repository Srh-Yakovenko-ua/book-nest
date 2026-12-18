"use client";

import type { BookView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import type { QueuePrioritySettings } from "./queue-priority";

import { useRemoveFromQueue, useReturnToReadingQueue } from "../api/use-reading-queue";
import { hasQueuePrioritySettings } from "./queue-priority";
import { queueAddFailure } from "./reading-queue-errors";

export type QueueRemovalConfirm = {
  isPending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  open: boolean;
};

type PendingConfirm = {
  bookId: string;
  onProceed?: () => void;
};

type QueueRemovalBook = Pick<BookView, "id"> & QueuePrioritySettings;

type QueueRemovalRequest = {
  book: QueueRemovalBook;
  onProceed?: () => void;
};

export function useRemoveFromQueueWithUndo() {
  const t = useTranslations("readingQueue.remove");
  const remove = useRemoveFromQueue();
  const returnToQueue = useReturnToReadingQueue();
  const removingBookIds = useRef(new Set<string>());
  const [pendingConfirm, setPendingConfirm] = useState<Nullable<PendingConfirm>>(null);
  const [isConfirming, setIsConfirming] = useState(false);

  async function returnBook(bookId: string, position: Nullable<number>) {
    try {
      const result = await returnToQueue.mutateAsync({ bookId, position });
      toast.success(
        result.kind === "alreadyQueued"
          ? t("alreadyQueued", { position: result.position })
          : t("returned", { position: result.position }),
      );
    } catch (error) {
      toast.error(returnFailureMessage(error));
    }
  }

  function returnFailureMessage(error: unknown): string {
    switch (queueAddFailure(error)) {
      case "alreadyQueued":
        return t("alreadyQueuedUnknown");
      case "closedStatus":
        return t("returnClosed");
      case "failed":
        return t("returnError");
    }
  }

  async function removeOnce(bookId: string): Promise<boolean> {
    if (removingBookIds.current.has(bookId)) return false;
    removingBookIds.current.add(bookId);
    try {
      return await removeAndOfferReturn(bookId);
    } finally {
      removingBookIds.current.delete(bookId);
    }
  }

  async function removeAndOfferReturn(bookId: string): Promise<boolean> {
    const removed = await remove.mutateAsync(bookId).catch(() => null);
    if (removed === null) {
      toast.error(t("error"));
      return false;
    }
    toast(t("toast"), {
      action: {
        label: t("returnAction"),
        onClick: () => void returnBook(bookId, removed.previousPosition),
      },
    });
    return true;
  }

  function request({ book, onProceed }: QueueRemovalRequest) {
    if (hasQueuePrioritySettings(book)) {
      setPendingConfirm({ bookId: book.id, onProceed });
      return;
    }
    onProceed?.();
    void removeOnce(book.id);
  }

  const confirmDialog: QueueRemovalConfirm = {
    isPending: isConfirming,
    onCancel: () => {
      if (!isConfirming) setPendingConfirm(null);
    },
    onConfirm: () => {
      if (pendingConfirm === null || removingBookIds.current.has(pendingConfirm.bookId)) return;
      const { bookId, onProceed } = pendingConfirm;
      setIsConfirming(true);
      void removeOnce(bookId).then((removed) => {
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
    remove: (bookId: string): Promise<boolean> => removeOnce(bookId),
    request,
  };
}
