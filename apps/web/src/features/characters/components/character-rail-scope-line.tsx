"use client";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { CardDescription } from "@/components/ui/card";

import type { CharacterRailScope } from "../model/character-rail-scope";

export function CharacterRailScopeLine({ scope }: { scope: CharacterRailScope }) {
  const t = useTranslations("characters.page.hub");

  return (
    <CardDescription className="flex min-w-0 items-start gap-2 border-b border-border pb-3 text-xs leading-snug">
      <UiIcon className="text-icon" name={scope.kind === "book" ? "book" : "globe"} size={14} />
      <span className="min-w-0 flex-1 wrap-anywhere">
        {scope.kind === "book" ? scope.appearance.book.title : t("allRelationships")}
      </span>
    </CardDescription>
  );
}
