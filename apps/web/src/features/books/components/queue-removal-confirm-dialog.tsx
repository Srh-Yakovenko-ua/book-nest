"use client";

import { useLocale, useTranslations } from "next-intl";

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

import type { QueueSetting } from "../model/queue-priority";
import type { QueueRemovalConfirm } from "../model/use-remove-from-queue-with-undo";

const LOST_SETTING_KEY = {
  date: "lost.date",
  priority: "lost.priority",
  reason: "lost.reason",
} as const satisfies Record<QueueSetting, string>;

export function QueueRemovalConfirmDialog({
  isPending,
  loss,
  onCancel,
  onCloseAutoFocus,
  onConfirm,
  open,
}: QueueRemovalConfirm & { onCloseAutoFocus?: (event: Event) => void }) {
  const t = useTranslations("readingQueue.remove.confirm");
  const locale = useLocale();
  const description =
    loss.length === 0
      ? t("description")
      : t("lostSettings", {
          settings: new Intl.ListFormat(locale, { type: "conjunction" }).format(
            loss.map((setting) => t(LOST_SETTING_KEY[setting])),
          ),
        });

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
          <AlertDialogDescription>{description}</AlertDialogDescription>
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
