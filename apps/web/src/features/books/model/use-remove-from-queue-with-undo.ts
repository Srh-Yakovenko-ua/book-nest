"use client";

import type { BookView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import type { QueuePrioritySettings } from "./queue-priority";

import { useRemoveFromQueue, useReturnToReadingQueue } from "../api/use-reading-queue";
import { hasQueuePrioritySettings } from "./queue-priority";
import { queueAddFailure } from "./reading-queue-errors";

export type QueueRemovalConfirm = {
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
  const [pendingConfirm, setPendingConfirm] = useState<Nullable<PendingConfirm>>(null);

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

  async function removeAndOfferReturn(bookId: string): Promise<void> {
    const removed = await remove.mutateAsync(bookId).catch(() => null);
    if (removed === null) {
      toast.error(t("error"));
      return;
    }
    toast(t("toast"), {
      action: {
        label: t("returnAction"),
        onClick: () => void returnBook(bookId, removed.previousPosition),
      },
    });
  }

  function request({ book, onProceed }: QueueRemovalRequest) {
    if (hasQueuePrioritySettings(book)) {
      setPendingConfirm({ bookId: book.id, onProceed });
      return;
    }
    onProceed?.();
    void removeAndOfferReturn(book.id);
  }

  const confirmDialog: QueueRemovalConfirm = {
    onCancel: () => setPendingConfirm(null),
    onConfirm: () => {
      if (pendingConfirm === null) return;
      setPendingConfirm(null);
      pendingConfirm.onProceed?.();
      void removeAndOfferReturn(pendingConfirm.bookId);
    },
    open: pendingConfirm !== null,
  };

  return {
    confirmDialog,
    isPending: remove.isPending,
    remove: removeAndOfferReturn,
    request,
  };
}
