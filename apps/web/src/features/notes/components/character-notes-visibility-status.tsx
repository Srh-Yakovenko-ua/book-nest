"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";

export function CharacterNotesVisibilityStatus({ bookTitle }: { bookTitle: Nullable<string> }) {
  const t = useTranslations("notes.characterTab.explicit");

  return (
    <p
      className="flex items-start gap-2 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-sm text-foreground"
      role="status"
    >
      <UiIcon className="mt-0.5 shrink-0 text-icon" name="eye" size={14} />
      <span className="min-w-0 wrap-anywhere">
        {bookTitle === null ? t("activeAll") : t("activeBook", { title: bookTitle })}
      </span>
    </p>
  );
}
