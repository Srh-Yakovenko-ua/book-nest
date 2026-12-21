"use client";

import { useTranslations } from "next-intl";

import type { SpoilerGateVariant } from "@/components/spoiler-gate";

import { SpoilerGate } from "@/components/spoiler-gate";

type NoteSpoilerGateProps = {
  onOpen: (trigger: HTMLButtonElement) => void;
  variant: SpoilerGateVariant;
};

export function NoteSpoilerGate({ onOpen, variant }: NoteSpoilerGateProps) {
  const t = useTranslations("common.spoiler");

  return (
    <SpoilerGate
      description={variant === "whole" ? t("wholeDescription") : undefined}
      reveal={{ label: t("showNote"), onReveal: onOpen }}
      title={t("hidden")}
      variant={variant}
    />
  );
}
