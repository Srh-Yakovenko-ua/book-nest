"use client";

import type { BookView } from "@app/shared";

import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { captureSession, isCurrentSession } from "@/lib/auth-bridge";
import { copyText } from "@/lib/copy-text";
import { linkSavedToast } from "@/lib/recovery-feedback";

import { useToggleFavoriteDedication } from "../api/use-toggle-favorite-dedication";

export type DedicationActions = {
  copy: (text: string) => Promise<boolean>;
  isTogglingFavorite: boolean;
  toggleFavorite: (book: BookView) => void;
};

type UseDedicationActionsOptions = {
  onFavoriteChanged?: (updated: BookView) => void;
};

export function useDedicationActions({
  onFavoriteChanged,
}: UseDedicationActionsOptions = {}): DedicationActions {
  const t = useTranslations("dedications");
  const favorite = useToggleFavoriteDedication();

  return {
    copy: async (text) => {
      const copied = await copyText(text);
      if (copied) {
        toast.success(t("copy.success"));
        return true;
      }
      toast.error(t("copy.error"));
      return false;
    },
    isTogglingFavorite: favorite.isPending,
    toggleFavorite: (book) => {
      const scope = captureSession();
      void favorite
        .mutateAsync({ id: book.id, isFavoriteDedication: !book.isFavoriteDedication })
        .then(
          (updated) => {
            onFavoriteChanged?.(updated);
            linkSavedToast({
              toastId: toast.success(
                updated.isFavoriteDedication ? t("favorite.added") : t("favorite.removed"),
              ),
              write: updated,
            });
          },
          () => {
            if (isCurrentSession(scope)) toast.error(t("favorite.error"));
          },
        );
    },
  };
}
