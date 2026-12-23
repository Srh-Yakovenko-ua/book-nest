"use client";

import type { ComponentProps, ReactNode } from "react";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

const EDITOR_FOOTER = {
  action:
    "h-auto min-h-11 grow basis-32 whitespace-normal aria-disabled:cursor-not-allowed aria-disabled:opacity-50 sm:min-h-10 sm:grow-0 sm:basis-auto sm:px-4",
  root: "flex shrink-0 flex-col gap-2 border-t border-border px-4 pt-3 pb-[max(--spacing(3),env(safe-area-inset-bottom))] sm:px-6",
} as const;

type RelationshipEditorFooterProps = {
  children: ReactNode;
  isBusy?: boolean;
  notice?: ReactNode;
};

export function RelationshipEditorAction(props: Omit<ComponentProps<typeof Button>, "className">) {
  return <Button {...props} className={EDITOR_FOOTER.action} />;
}

export function RelationshipEditorFooter({
  children,
  isBusy = false,
  notice,
}: RelationshipEditorFooterProps) {
  const t = useTranslations("common.form");

  return (
    <div className={EDITOR_FOOTER.root}>
      {notice}
      <span aria-live="polite" className="sr-only">
        {isBusy ? t("saving") : null}
      </span>
      <div className="flex flex-wrap gap-2.5 sm:justify-end">{children}</div>
    </div>
  );
}
