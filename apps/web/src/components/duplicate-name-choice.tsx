"use client";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

type DuplicateNameChoiceProps = {
  message: string;
  onRename: () => void;
  onSelect: () => void;
  selectLabel?: string;
};

export function DuplicateNameChoice({
  message,
  onRename,
  onSelect,
  selectLabel,
}: DuplicateNameChoiceProps) {
  const t = useTranslations("common.form.duplicate");

  return (
    <div
      className="flex flex-col items-start gap-3 rounded-lg border border-warning/30 bg-warning-soft px-3 py-2.5"
      role="alert"
    >
      <p className="text-sm text-foreground">{message}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          className="h-auto min-h-11 whitespace-normal sm:min-h-8"
          onClick={onSelect}
          type="button"
          variant="secondary"
        >
          {selectLabel ?? t("select")}
        </Button>
        <Button
          className="h-auto min-h-11 whitespace-normal sm:min-h-8"
          onClick={onRename}
          type="button"
          variant="ghost"
        >
          {t("rename")}
        </Button>
      </div>
    </div>
  );
}
