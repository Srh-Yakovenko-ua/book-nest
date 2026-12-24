"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { useWriteFailureToast } from "@/hooks/use-write-failure-toast";
import { useRouter } from "@/i18n/navigation";
import { linkSavedToast } from "@/lib/recovery-feedback";

import type { LibraryActions } from "../model/book-card-actions";

import { useToggleFavorite } from "../api/use-book-actions";
import { useRemoveFromQueueWithUndo } from "../model/use-remove-from-queue-with-undo";

type FavoriteToggle = { id: string; isFavorite: boolean };

type LibraryActionsOptions = {
  onFavoriteToggled?: (toggle: FavoriteToggle) => void;
};

export function useLibraryActions({
  onFavoriteToggled,
}: LibraryActionsOptions = {}): LibraryActions {
  const t = useTranslations("books.library");
  const router = useRouter();

  const toggleFavorite = useToggleFavorite();
  const showWriteFailure = useWriteFailureToast();
  const removeFromQueue = useRemoveFromQueueWithUndo();
  const heldBookIds = useRef(new Set<string>());
  const [pendingBookIds, setPendingBookIds] = useState<ReadonlySet<string>>(() => new Set());

  function holdBooks(bookIds: readonly string[]): Nullable<() => void> {
    const held = heldBookIds.current;
    const ids = [...new Set(bookIds)];
    if (ids.some((id) => held.has(id))) return null;
    for (const id of ids) held.add(id);
    setPendingBookIds(new Set(held));
    return () => {
      for (const id of ids) held.delete(id);
      setPendingBookIds(new Set(held));
    };
  }

  function announceFavoriteToggled({ toggle, write }: { toggle: FavoriteToggle; write: unknown }) {
    if (onFavoriteToggled !== undefined) {
      onFavoriteToggled(toggle);
      return;
    }
    linkSavedToast({
      toastId: toast.success(
        toggle.isFavorite ? t("toast.favoriteAdded") : t("toast.favoriteRemoved"),
      ),
      write,
    });
  }

  return {
    isBookPending: (bookId) => pendingBookIds.has(bookId),
    onEdit: (bookId) => router.push(`/books/${bookId}/edit`),
    onRemoveFromQueue: async (target) => {
      const release = holdBooks([target.bookId]);
      if (release === null) return false;
      return removeFromQueue.remove(target).finally(release);
    },
    onToggleFavorite: ({ id, isFavorite }) => {
      if (toggleFavorite.isBookPending(id)) return;
      const release = holdBooks([id]);
      if (release === null) return;
      void toggleFavorite
        .mutateAsync({ id, isFavorite })
        .then(
          (updated) => announceFavoriteToggled({ toggle: { id, isFavorite }, write: updated }),
          (error: unknown) => showWriteFailure({ error, rejected: t("toast.error") }),
        )
        .finally(release);
    },
  };
}
