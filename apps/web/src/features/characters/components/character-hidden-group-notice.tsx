"use client";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";

import type { SpoilerFieldReveal } from "../model/character-spoiler";

import { SpoilerRevealButton } from "./spoiler-reveal-button";

type CharacterHiddenGroupNoticeProps = {
  hidden: boolean;
  reveal: SpoilerFieldReveal;
};

export function CharacterHiddenGroupNotice({ hidden, reveal }: CharacterHiddenGroupNoticeProps) {
  const t = useTranslations("characters.spoiler");

  if (!hidden) {
    if (!reveal.revealed) return null;
    return (
      <div className="flex">
        <SpoilerRevealButton hidden={false} reveal={reveal} />
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-lg border border-dashed border-border bg-secondary/50 px-3 py-2.5">
      <span className="flex items-center gap-2 text-sm text-muted-foreground">
        <UiIcon name="eye-off" size={16} />
        {t("hidden")}
      </span>
      <SpoilerRevealButton hidden reveal={reveal} />
    </div>
  );
}
