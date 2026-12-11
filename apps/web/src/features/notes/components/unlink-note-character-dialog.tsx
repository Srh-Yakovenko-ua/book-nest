"use client";

import { useTranslations } from "next-intl";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type UnlinkNoteCharacterDialogProps = {
  isUnlinking: boolean;
  onCloseAutoFocus: (event: Event) => void;
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function UnlinkNoteCharacterDialog({
  isUnlinking,
  onCloseAutoFocus,
  onConfirm,
  onOpenChange,
  open,
}: UnlinkNoteCharacterDialogProps) {
  const t = useTranslations("notes.unlinkDialog");

  return (
    <AlertDialog onOpenChange={onOpenChange} open={open}>
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus} size="sm">
        <AlertDialogHeader>
          <AlertDialogTitle>{t("title")}</AlertDialogTitle>
          <AlertDialogDescription>{t("description")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isUnlinking}>{t("cancel")}</AlertDialogCancel>
          <AlertDialogAction
            aria-disabled={isUnlinking}
            className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
            onClick={(event) => {
              event.preventDefault();
              if (isUnlinking) return;
              onConfirm();
            }}
          >
            {isUnlinking ? t("unlinking") : t("confirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
