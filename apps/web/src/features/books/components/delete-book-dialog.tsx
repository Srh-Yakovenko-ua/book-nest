"use client";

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

type DeleteBookDialogProps = {
  cancelLabel: string;
  confirmLabel: string;
  deletingLabel: string;
  description: string;
  isDeleting: boolean;
  onCloseAutoFocus?: (event: Event) => void;
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  title: string;
};

export function DeleteBookDialog({
  cancelLabel,
  confirmLabel,
  deletingLabel,
  description,
  isDeleting,
  onCloseAutoFocus,
  onConfirm,
  onOpenChange,
  open,
  title,
}: DeleteBookDialogProps) {
  return (
    <AlertDialog onOpenChange={onOpenChange} open={open}>
      <AlertDialogContent
        aria-busy={isDeleting}
        onCloseAutoFocus={onCloseAutoFocus}
        onOpenAutoFocus={keepFocusInDialogWhileDisabled}
        size="sm"
      >
        <AlertDialogHeader>
          <AlertDialogMedia>
            <UiIcon name="alert-triangle" size={24} />
          </AlertDialogMedia>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction
            disabled={isDeleting}
            onClick={(event) => {
              event.preventDefault();
              onConfirm();
            }}
            variant="destructive"
          >
            {isDeleting ? deletingLabel : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
