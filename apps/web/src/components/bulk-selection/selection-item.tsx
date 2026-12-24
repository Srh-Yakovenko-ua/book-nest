import type { ReactNode } from "react";

import { useTranslations } from "next-intl";

export type SelectionItemView =
  | { kind: "checking" }
  | { kind: "ready"; subtitle?: string; thumb?: ReactNode; title: string }
  | { kind: "restricted" };

export function SelectionItem({ action, item }: { action?: ReactNode; item: SelectionItemView }) {
  const t = useTranslations("common.bulkSelection.review");

  return (
    <li className="flex min-h-14 items-center gap-3 border-b border-border py-1 last:border-b-0">
      {item.kind === "ready" ? item.thumb : null}
      <div className="flex min-w-0 flex-1 flex-col">
        {item.kind === "ready" ? (
          <>
            <span className="text-sm font-medium wrap-anywhere text-ink">{item.title}</span>
            {item.subtitle === undefined ? null : (
              <span className="text-xs wrap-anywhere text-muted-foreground">{item.subtitle}</span>
            )}
          </>
        ) : (
          <span className="text-sm text-muted-foreground">
            {item.kind === "checking" ? t("checking") : t("restricted")}
          </span>
        )}
      </div>
      {action}
    </li>
  );
}
