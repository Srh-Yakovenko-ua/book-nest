"use client";

import type { Ref } from "react";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { SpoilerGate } from "@/components/spoiler-gate";
import { Button } from "@/components/ui/button";

type HomeMemorySpoilerProps = {
  buttonRef: Ref<HTMLButtonElement>;
  label: string;
  onClick: () => void;
};

export function HomeMemorySpoiler({ buttonRef, label, onClick }: HomeMemorySpoilerProps) {
  const t = useTranslations("common.spoiler");

  return (
    <SpoilerGate
      reveal={{ label, onReveal: onClick, ref: buttonRef }}
      title={t("hidden")}
      variant="compact"
    />
  );
}

export function HomeMemorySpoilerHide({ buttonRef, label, onClick }: HomeMemorySpoilerProps) {
  return (
    <Button className="h-11 sm:h-8" onClick={onClick} ref={buttonRef} size="sm" variant="ghost">
      <UiIcon name="eye-off" size={14} />
      {label}
    </Button>
  );
}
