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

import type { CharacterFactBook } from "../model/character-fact-books";

type CharacterFactsRevealDialogProps = {
  book: CharacterFactBook;
  onCancel: () => void;
  onCloseAutoFocus: (event: Event) => void;
  onConfirm: (book: CharacterFactBook) => void;
  open: boolean;
};

export function CharacterFactsRevealDialog({
  book,
  onCancel,
  onCloseAutoFocus,
  onConfirm,
  open,
}: CharacterFactsRevealDialogProps) {
  const t = useTranslations("characters.facts.explicit.confirm");

  return (
    <AlertDialog
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
      open={open}
    >
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus} size="sm">
        <AlertDialogHeader>
          <AlertDialogMedia>
            <UiIcon name="eye" size={24} />
          </AlertDialogMedia>
          <AlertDialogTitle>{t("title")}</AlertDialogTitle>
          <AlertDialogDescription className="wrap-anywhere">
            {t("description", { title: book.title })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
          <AlertDialogAction onClick={() => onConfirm(book)}>{t("confirm")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
