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

import type { CharacterFactsScope } from "../api/character-keys";

import { useCharacterFactsTotal } from "../api/use-character-facts-total";
import { toUnlinkFactsImpact, UnlinkFactsImpact } from "./unlink-facts-impact";

type UnlinkCharacterDialogProps = {
  isUnlinking: boolean;
  names: UnlinkCharacterNames;
  onCloseAutoFocus?: (event: Event) => void;
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  scope: CharacterFactsScope;
};

type UnlinkCharacterNames = {
  book: string;
  character: string;
};

export function UnlinkCharacterDialog({
  isUnlinking,
  names,
  onCloseAutoFocus,
  onConfirm,
  onOpenChange,
  open,
  scope,
}: UnlinkCharacterDialogProps) {
  return (
    <AlertDialog
      onOpenChange={(next) => {
        if (!next && isUnlinking) return;
        onOpenChange(next);
      }}
      open={open}
    >
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus} size="sm">
        <UnlinkConfirmation
          isEnabled={open && !isUnlinking}
          isUnlinking={isUnlinking}
          names={names}
          onConfirm={onConfirm}
          scope={scope}
        />
      </AlertDialogContent>
    </AlertDialog>
  );
}

function UnlinkConfirmation({
  isEnabled,
  isUnlinking,
  names,
  onConfirm,
  scope,
}: {
  isEnabled: boolean;
  isUnlinking: boolean;
  names: UnlinkCharacterNames;
  onConfirm: () => void;
  scope: CharacterFactsScope;
}) {
  const t = useTranslations("characters.unlink");
  const factsTotal = useCharacterFactsTotal({ ...scope, enabled: isEnabled });

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogMedia>
          <UiIcon name="book-x" size={24} />
        </AlertDialogMedia>
        <AlertDialogTitle className="wrap-anywhere">
          {t("title", { book: names.book, character: names.character })}
        </AlertDialogTitle>
        <AlertDialogDescription>{t("description")}</AlertDialogDescription>
      </AlertDialogHeader>
      <UnlinkFactsImpact impact={toUnlinkFactsImpact(factsTotal)} />
      <AlertDialogFooter>
        <AlertDialogCancel disabled={isUnlinking}>{t("cancel")}</AlertDialogCancel>
        <AlertDialogAction
          disabled={isUnlinking || factsTotal.isPending}
          onClick={(event) => {
            event.preventDefault();
            onConfirm();
          }}
          variant="destructive"
        >
          {isUnlinking ? t("unlinking") : t("confirm")}
        </AlertDialogAction>
      </AlertDialogFooter>
    </>
  );
}
