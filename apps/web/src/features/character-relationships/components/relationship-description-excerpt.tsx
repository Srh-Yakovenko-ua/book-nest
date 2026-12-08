"use client";

import type { SafeBookStateView } from "@app/shared";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";

export function RelationshipDescriptionExcerpt({ state }: { state: SafeBookStateView }) {
  const t = useTranslations("relationships.card");

  if (state.description !== null) {
    return (
      <p className="line-clamp-2 text-sm leading-relaxed wrap-anywhere whitespace-pre-line text-foreground">
        {state.description}
      </p>
    );
  }
  if (!state.descriptionHidden) return null;

  return (
    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <UiIcon className="shrink-0" name="eye-off" size={14} />
      {t("descriptionHidden")}
    </p>
  );
}
