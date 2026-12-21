"use client";

import { useTranslations } from "next-intl";

import { SpoilerGate } from "@/components/spoiler-gate";

type QuoteSpoilerGateProps = {
  onReveal: (trigger: HTMLButtonElement) => void;
};

export function QuoteSpoilerGate({ onReveal }: QuoteSpoilerGateProps) {
  const t = useTranslations("common.spoiler");

  return (
    <SpoilerGate
      description={t("wholeDescription")}
      reveal={{ label: t("showQuote"), onReveal }}
      title={t("hidden")}
    />
  );
}
