"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";

type CharacterBooksRecoveryProps = {
  onBack: Nullable<() => void>;
};

export function CharacterBooksRecovery({ onBack }: CharacterBooksRecoveryProps) {
  const t = useTranslations("characters.page");
  const tBooks = useTranslations("characters.page.hub.books");
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-card/60 px-6 py-10 text-center"
    >
      <span className="grid size-12 place-items-center rounded-full bg-accent text-icon">
        <UiIcon name="book-x" size={20} />
      </span>
      <h2 className="font-heading text-lg font-semibold text-ink" id={titleId}>
        {t("unavailableTitle")}
      </h2>
      <p className="max-w-md text-sm text-muted-foreground">{t("unavailableDescription")}</p>
      {onBack === null ? null : (
        <Button onClick={onBack} size="sm" variant="secondary">
          <UiIcon name="chevron-left" size={14} />
          {tBooks("back")}
        </Button>
      )}
    </section>
  );
}
