"use client";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { keepFocusInDialogWhileDisabled } from "@/lib/dialog-initial-focus";

import type { QueueRemovalConfirm } from "../model/use-remove-from-queue-with-undo";

export function QueueRemovalConfirmDialog({
  isPending,
  onCancel,
  onCloseAutoFocus,
  onConfirm,
  open,
}: QueueRemovalConfirm & { onCloseAutoFocus?: (event: Event) => void }) {
  const t = useTranslations("readingQueue.remove.confirm");

  return (
    <AlertDialog
      onOpenChange={(next) => {
        if (!next && !isPending) onCancel();
      }}
      open={open}
    >
      <AlertDialogContent
        aria-busy={isPending}
        onCloseAutoFocus={onCloseAutoFocus}
        onOpenAutoFocus={keepFocusInDialogWhileDisabled}
        size="sm"
      >
        <AlertDialogHeader>
          <AlertDialogMedia>
            <UiIcon name="x-circle" size={24} />
          </AlertDialogMedia>
          <AlertDialogTitle>{t("title")}</AlertDialogTitle>
          <AlertDialogDescription>{t("description")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>{t("cancel")}</AlertDialogCancel>
          <AlertDialogAction
            disabled={isPending}
            onClick={(event) => {
              event.preventDefault();
              onConfirm();
            }}
            variant="destructive"
          >
            {isPending ? t("removing") : t("confirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
