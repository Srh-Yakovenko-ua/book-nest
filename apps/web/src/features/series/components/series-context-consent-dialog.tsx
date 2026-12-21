"use client";

import type { Nullable, SeriesBookView } from "@app/shared";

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

type SeriesContextConsentDialogProps = {
  book: Nullable<SeriesBookView>;
  onCancel: () => void;
  onConfirm: () => void;
};

export function SeriesContextConsentDialog({
  book,
  onCancel,
  onConfirm,
}: SeriesContextConsentDialogProps) {
  const t = useTranslations("common");

  return (
    <AlertDialog
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
      open={book !== null}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia>
            <UiIcon name="eye" size={24} />
          </AlertDialogMedia>
          <AlertDialogTitle>{t("spoiler.widerContext.title")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("spoiler.widerContext.description", { book: book?.title ?? "" })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("confirmation.cancel")}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>
            {t("spoiler.widerContext.confirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
