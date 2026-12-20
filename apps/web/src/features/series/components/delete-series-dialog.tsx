"use client";

import { useTranslations } from "next-intl";

import type { ConfirmationPhase } from "@/components/destructive-confirmation";

import { DestructiveConfirmation } from "@/components/destructive-confirmation";

type DeleteSeriesDialogProps = {
  booksCount: number;
  onCloseAutoFocus: (event: Event) => void;
  onConfirm: () => Promise<void>;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  phase: ConfirmationPhase;
  seriesName: string;
};

export function DeleteSeriesDialog({
  booksCount,
  onCloseAutoFocus,
  onConfirm,
  onOpenChange,
  open,
  phase,
  seriesName,
}: DeleteSeriesDialogProps) {
  const t = useTranslations("series.deleteDialog");
  const tCommon = useTranslations("common");
  const consequences = [
    ...(booksCount > 0 ? [t("booksRemain", { count: booksCount })] : []),
    t("notesUnavailable"),
    t("afterPurge"),
  ];

  return (
    <DestructiveConfirmation
      confirmLabel={t("confirm")}
      description={t("toTrash", { name: seriesName })}
      onCloseAutoFocus={onCloseAutoFocus}
      onConfirm={onConfirm}
      onOpenChange={onOpenChange}
      open={open}
      pendingLabel={tCommon("pending.deleting")}
      phase={phase}
      title={t("title")}
    >
      <ul className="flex list-disc flex-col gap-1.5 rounded-lg bg-secondary/50 py-2.5 pr-3 pl-8 text-sm text-foreground">
        {consequences.map((consequence) => (
          <li className="wrap-break-word" key={consequence}>
            {consequence}
          </li>
        ))}
      </ul>
    </DestructiveConfirmation>
  );
}
