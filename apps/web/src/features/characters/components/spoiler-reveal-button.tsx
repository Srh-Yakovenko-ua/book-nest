"use client";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";

import { revealFocusTarget, type SpoilerFieldReveal } from "../model/character-spoiler";

type SpoilerRevealButtonProps = {
  hidden: boolean;
  reveal: SpoilerFieldReveal;
};

export function SpoilerRevealButton({ hidden, reveal }: SpoilerRevealButtonProps) {
  const t = useTranslations("characters.spoiler");

  if (hidden) {
    return (
      <Button
        aria-busy={reveal.pending || undefined}
        className="h-11 aria-busy:cursor-progress sm:h-8"
        onClick={reveal.pending ? undefined : reveal.onReveal}
        size="sm"
        variant="secondary"
        {...revealFocusTarget(reveal.field)}
      >
        {reveal.pending ? <Spinner size="sm" /> : <UiIcon name="eye" size={14} />}
        {t(`show.${reveal.field}`)}
      </Button>
    );
  }

  if (!reveal.revealed) return null;

  return (
    <Button
      className="h-11 sm:h-8"
      onClick={reveal.onHide}
      size="sm"
      variant="ghost"
      {...revealFocusTarget(reveal.field)}
    >
      <UiIcon name="eye-off" size={14} />
      {t(`hide.${reveal.field}`)}
    </Button>
  );
}
