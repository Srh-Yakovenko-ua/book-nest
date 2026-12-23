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

type DiscardChangesDialogProps = {
  cancelLabel?: string;
  confirmLabel?: string;
  description?: string;
  isUnresolved?: boolean;
  onCloseAutoFocus?: (event: Event) => void;
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  title?: string;
};

export function DiscardChangesDialog({
  cancelLabel,
  confirmLabel,
  description,
  isUnresolved = false,
  onCloseAutoFocus,
  onConfirm,
  onOpenChange,
  open,
  title,
}: DiscardChangesDialogProps) {
  const tCommon = useTranslations("common");
  const t = useTranslations("common.discardChanges");
  const copy = isUnresolved
    ? {
        confirm: tCommon("close"),
        description: tCommon("form.unknownExit"),
        title: tCommon("outcome.unknownTitle"),
      }
    : {
        confirm: confirmLabel ?? t("confirm"),
        description: description ?? t("description"),
        title: title ?? t("title"),
      };

  return (
    <AlertDialog onOpenChange={onOpenChange} open={open}>
      <AlertDialogContent
        className="w-[calc(100%-2rem)] data-[size=sm]:sm:max-w-md"
        onCloseAutoFocus={onCloseAutoFocus}
        size="sm"
      >
        <AlertDialogHeader>
          <AlertDialogMedia>
            <UiIcon name="alert-triangle" size={24} />
          </AlertDialogMedia>
          <AlertDialogTitle>{copy.title}</AlertDialogTitle>
          <AlertDialogDescription>{copy.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-col group-data-[size=sm]/alert-dialog-content:flex">
          <AlertDialogCancel>{cancelLabel ?? t("cancel")}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} variant="destructive">
            {copy.confirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
