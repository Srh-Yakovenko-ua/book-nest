"use client";

import { ChevronLeft } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

export function GraphPanelBackButton({ name, onBack }: { name: string; onBack: () => void }) {
  const t = useTranslations("relationships.workspace.panel");

  return (
    <Button
      className="-ml-2 max-w-full shrink-0 self-start group-data-compact/panel:h-11"
      onClick={onBack}
      size="sm"
      type="button"
      variant="ghost"
    >
      <ChevronLeft aria-hidden />
      <span className="min-w-0 truncate">{t("backTo", { name })}</span>
    </Button>
  );
}
