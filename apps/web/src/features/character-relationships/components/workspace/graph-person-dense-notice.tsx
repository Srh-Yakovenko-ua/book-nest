"use client";

import { Info } from "lucide-react";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

import { GRAPH_NOTICE_ROW } from "./graph-notice-row";

export function GraphPersonDenseNotice({ visible }: { visible: boolean }) {
  const t = useTranslations("relationships.workspace.notices");

  return (
    <div className={cn(!visible && "sr-only")} role="status">
      {visible ? (
        <div className={GRAPH_NOTICE_ROW}>
          <Info aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 text-foreground">{t("overBudget")}</span>
        </div>
      ) : null}
    </div>
  );
}
