"use client";

import type { CharacterAggregateFactView } from "@app/shared";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { TruncatedText } from "@/components/truncated-text";
import { cn } from "@/lib/utils";

type CharacterFactLocationProps = Pick<CharacterAggregateFactView, "book" | "chapter" | "page"> & {
  className?: string;
};

export function CharacterFactLocation({
  book,
  chapter,
  className,
  page,
}: CharacterFactLocationProps) {
  const t = useTranslations("characters.facts");

  return (
    <p className={cn("flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground", className)}>
      <UiIcon className="shrink-0 text-icon" name="book" size={13} />
      <span className="sr-only">{t("source")}</span>
      <TruncatedText text={book.title} />
      {chapter === null ? null : (
        <>
          <span aria-hidden>·</span>
          <TruncatedText text={chapter} />
        </>
      )}
      {page === null ? null : (
        <>
          <span aria-hidden>·</span>
          <span className="shrink-0 whitespace-nowrap tabular-nums">{t("page", { page })}</span>
        </>
      )}
    </p>
  );
}
