"use client";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";

type BookDeleteConsequencesProps = {
  count: number;
  leavesQueue: boolean;
};

export function BookDeleteConsequences({ count, leavesQueue }: BookDeleteConsequencesProps) {
  const t = useTranslations("books.deleteConfirm.consequences");

  return (
    <div className="flex items-start gap-2 rounded-lg bg-secondary/50 px-3 py-2.5 text-sm text-muted-foreground">
      <UiIcon className="mt-0.5" name="info" size={16} />
      <ul className="flex min-w-0 flex-col gap-1">
        <li className="wrap-break-word">{t("trash", { count })}</li>
        <li className="wrap-break-word">{t("related", { count })}</li>
        <li className="wrap-break-word">{t("purge", { count })}</li>
        {leavesQueue ? <li className="wrap-break-word">{t("queue", { count })}</li> : null}
      </ul>
    </div>
  );
}
