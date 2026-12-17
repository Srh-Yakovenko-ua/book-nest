"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { DetailSectionHeader } from "@/components/detail-section-header";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";

type CharacterContextRecoveryProps = {
  heading: string;
  onShowAllBooks: () => void;
};

export function CharacterContextRecovery({
  heading,
  onShowAllBooks,
}: CharacterContextRecoveryProps) {
  const t = useTranslations("characters.page.hub.contextRecovery");
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <DetailSectionHeader id={headingId} title={heading} />
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-card/60 px-6 py-10 text-center">
        <span className="grid size-12 place-items-center rounded-full bg-accent text-icon">
          <UiIcon name="book-x" size={20} />
        </span>
        <h3 className="font-heading text-lg font-semibold text-ink">{t("title")}</h3>
        <Button onClick={onShowAllBooks} size="sm" variant="secondary">
          <UiIcon name="globe" size={14} />
          {t("showAllBooks")}
        </Button>
      </div>
    </section>
  );
}
