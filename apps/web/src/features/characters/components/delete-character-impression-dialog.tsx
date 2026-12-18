"use client";

import { useTranslations } from "next-intl";
import { useRef } from "react";
import { toast } from "sonner";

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

import { useUpdateBookCharacter } from "../api/use-update-book-character";
import { CLEARED_CHARACTER_IMPRESSION } from "../model/character-impression-form";

type DeleteCharacterImpressionDialogProps = {
  bookId: string;
  characterId: string;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
  onDeleted: () => void;
  open: boolean;
};

export function DeleteCharacterImpressionDialog({
  bookId,
  characterId,
  onClose,
  onCloseAutoFocus,
  onDeleted,
  open,
}: DeleteCharacterImpressionDialogProps) {
  const t = useTranslations("characters.page.hub.impressions");
  const updateBookCharacter = useUpdateBookCharacter();
  const isDeleting = updateBookCharacter.isPending;
  const submitInFlightRef = useRef(false);

  function confirmDelete() {
    if (submitInFlightRef.current) return;
    submitInFlightRef.current = true;
    updateBookCharacter.mutate(
      { bookId, characterId, input: CLEARED_CHARACTER_IMPRESSION },
      {
        onError: () => toast.error(t("toast.deleteError")),
        onSettled: () => {
          submitInFlightRef.current = false;
        },
        onSuccess: () => {
          toast.success(t("toast.deleted"));
          onDeleted();
        },
      },
    );
  }

  return (
    <AlertDialog
      onOpenChange={(next) => {
        if (!next && !isDeleting) onClose();
      }}
      open={open}
    >
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus} size="sm">
        <AlertDialogHeader>
          <AlertDialogMedia>
            <UiIcon name="alert-triangle" size={24} />
          </AlertDialogMedia>
          <AlertDialogTitle>{t("delete.title")}</AlertDialogTitle>
          <AlertDialogDescription>{t("delete.description")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>{t("delete.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            disabled={isDeleting}
            onClick={(event) => {
              event.preventDefault();
              confirmDelete();
            }}
            variant="destructive"
          >
            {isDeleting ? t("delete.deleting") : t("delete.confirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
