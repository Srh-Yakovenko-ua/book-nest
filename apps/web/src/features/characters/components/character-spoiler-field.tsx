"use client";

import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { UiIcon } from "@/components/icons";

import type { SpoilerFieldReveal } from "../model/character-spoiler";

import { SpoilerRevealButton } from "./spoiler-reveal-button";

type CharacterSpoilerFieldProps = {
  children: ReactNode;
  hidden: boolean;
  label: string;
  placeholder?: ReactNode;
  reveal?: SpoilerFieldReveal;
};

export function CharacterSpoilerField({
  children,
  hidden,
  label,
  placeholder,
  reveal,
}: CharacterSpoilerFieldProps) {
  const t = useTranslations("characters.spoiler");
  const labelId = useId();

  return (
    <div aria-labelledby={labelId} className="flex flex-col gap-1.5" role="group">
      <span
        className="text-xs font-medium tracking-wide text-muted-foreground uppercase"
        id={labelId}
      >
        {label}
      </span>
      {hidden ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-dashed border-border bg-secondary/50 px-3 py-2.5">
          {placeholder}
          <span className="flex min-w-0 flex-1 items-center gap-2 text-sm text-muted-foreground">
            <UiIcon name="eye-off" size={16} />
            {t("hidden")}
          </span>
          {reveal === undefined ? null : <SpoilerRevealButton hidden reveal={reveal} />}
        </div>
      ) : (
        <div className="flex flex-col items-start gap-2">
          <div className="w-full text-sm leading-relaxed text-foreground">{children}</div>
          {reveal === undefined ? null : <SpoilerRevealButton hidden={false} reveal={reveal} />}
        </div>
      )}
    </div>
  );
}
